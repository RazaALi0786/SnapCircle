-- Harden public.handle_new_user() against username collisions, invalid
-- metadata, and concurrent signups while strictly guaranteeing that no
-- auth.users row is ever silently created without a public.profiles row.
--
-- Forward-only migration: replaces public.handle_new_user() in place without
-- dropping/altering the existing on_auth_user_created trigger, public.profiles
-- table/constraints, RLS policies, or any existing user profile/username.
--
-- DO NOT APPLY AUTOMATICALLY: review and approve before running in Supabase.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  raw_username text;
  uuid_hex text;
  candidates text[];
  candidate text;
  candidate_idx integer;
  total_candidates integer;
  violated_constraint text;
begin
  raw_username := nullif(
    pg_catalog.btrim(coalesce(new.raw_user_meta_data ->> 'username', '')),
    ''
  );
  uuid_hex := pg_catalog.replace(new.id::text, '-', '');

  -- Always include deterministic, UUID-derived fallback usernames that match
  -- both the app regex (`^[a-zA-Z0-9_]+$`) and DB length constraint (2..32).
  -- Candidates 1..5 also stay within the app's 2..24 char limit so users can
  -- edit profiles smoothly; the final 32-char candidate is a 120-bit backstop.
  candidates := array[
    'member_' || pg_catalog.left(uuid_hex, 8),
    'member_' || pg_catalog.left(uuid_hex, 12),
    'member_' || pg_catalog.left(uuid_hex, 16),
    'm_' || pg_catalog.left(uuid_hex, 22),
    'u_' || pg_catalog.left(uuid_hex, 30)
  ];

  -- Preserve the user's requested username as the first candidate ONLY when it
  -- satisfies the application's signup/profile username validation rules.
  if raw_username is not null
    and pg_catalog.char_length(raw_username) between 2 and 24
    and raw_username ~ '^[a-zA-Z0-9_]+$'
  then
    candidates := array[raw_username] || candidates;
  end if;

  total_candidates := pg_catalog.array_length(candidates, 1);

  -- Concurrency-safe insert loop: relies directly on the case-insensitive
  -- unique index `profiles_username_lower_unique` instead of a race-prone
  -- SELECT-then-INSERT check. Only retries on that specific index violation;
  -- any other error re-raises and rolls back the signup transaction so an
  -- auth.users row is never silently left without a profile.
  for candidate_idx in 1..total_candidates loop
    candidate := candidates[candidate_idx];
    begin
      insert into public.profiles (id, username)
      values (new.id, candidate);

      return new;
    exception
      when unique_violation then
        get stacked diagnostics violated_constraint = constraint_name;

        -- If a profile already exists for this exact auth.users ID, return safely.
        if violated_constraint = 'profiles_pkey' then
          return new;
        end if;

        -- Retry next deterministic candidate only for username collisions
        -- while candidates remain. Re-raise on exhausted attempts or any
        -- unrelated unique violation.
        if violated_constraint = 'profiles_username_lower_unique'
          and candidate_idx < total_candidates
        then
          continue;
        end if;

        raise;
    end;
  end loop;

  raise exception using
    errcode = '23505',
    message = 'Could not allocate a unique username for the new profile';
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;
