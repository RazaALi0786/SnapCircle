-- Phase F, Step 1 (Security-Hardened): Profile avatar database & security foundation.
-- Forward-only migration; preserves existing profiles rows, legacy avatar_url column,
-- RLS SELECT behavior, and circle-media bucket/policies unchanged.
--
-- IMPORTANT UPLOAD ARCHITECTURE DECISION:
-- PostgreSQL cannot inspect raw image magic bytes inside Storage objects. If
-- authenticated users had direct INSERT access to profile-avatars or direct EXECUTE
-- access to set_profile_custom_avatar(), a caller using their own JWT could bypass
-- client/Next.js validation and store arbitrary bytes with a forged MIME header.
-- Therefore:
--   1. NO direct INSERT policy is granted to `authenticated` on `profile-avatars`.
--   2. `public.set_profile_custom_avatar(p_user_id, p_avatar_path)` is executable
--      only by `service_role` (never exposed to browser code) so that a trusted
--      server-side uploader (e.g., Supabase Edge Function or server-only route)
--      MUST validate magic bytes BEFORE uploading and activating the avatar.
--   3. Preset selection, clearing, reading active avatars, and cleaning up inactive
--      old avatars continue to use standard `authenticated` RLS/RPCs.

-- 1. Profile avatar state columns and integrity constraints
alter table public.profiles
  add column if not exists avatar_type text not null default 'none',
  add column if not exists avatar_preset_id text,
  add column if not exists avatar_path text;

do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'profiles_avatar_type_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_avatar_type_check
      check (avatar_type in ('none', 'preset', 'custom'));
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'profiles_avatar_preset_id_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_avatar_preset_id_check
      check (
        avatar_preset_id is null
        or avatar_preset_id in (
          'terracotta-arch',
          'olive-sun',
          'stone-rings',
          'clay-horizon',
          'sage-frame',
          'warm-monogram',
          'linen-crescent',
          'amber-pebble'
        )
      );
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'profiles_avatar_state_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_avatar_state_check
      check (
        (avatar_type = 'none' and avatar_preset_id is null and avatar_path is null)
        or (avatar_type = 'preset' and avatar_preset_id is not null and avatar_path is null)
        or (avatar_type = 'custom' and avatar_path is not null and avatar_preset_id is null)
      );
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'profiles_avatar_path_format_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_avatar_path_format_check
      check (
        avatar_path is null
        or avatar_path ~ (
          '^'
          || id::text
          || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$'
        )
      );
  end if;
end;
$$;

-- Ensures two profiles can never reference the same Storage object and speeds up
-- active-avatar checks in Storage RLS policies.
create unique index if not exists profiles_avatar_path_unique
  on public.profiles (avatar_path)
  where avatar_path is not null;

-- 2. Private Storage bucket creation with strict non-destructive conflict verification.
-- Creates `profile-avatars` if absent. If it already exists, verifies its exact
-- security configuration and aborts instead of silently overwriting it.
do $$
declare
  existing_bucket storage.buckets%rowtype;
  expected_mime_types text[] := array['image/jpeg', 'image/png', 'image/webp'];
begin
  select bucket.* into existing_bucket
  from storage.buckets as bucket
  where bucket.id = 'profile-avatars';

  if not found then
    insert into storage.buckets (
      id,
      name,
      public,
      file_size_limit,
      allowed_mime_types
    )
    values (
      'profile-avatars',
      'profile-avatars',
      false,
      5242880,
      expected_mime_types
    );
  elsif existing_bucket.name is distinct from 'profile-avatars'
    or existing_bucket.public is distinct from false
    or existing_bucket.file_size_limit is distinct from 5242880
    or existing_bucket.allowed_mime_types is null
    or pg_catalog.array_length(existing_bucket.allowed_mime_types, 1) is distinct from 3
    or not (
      existing_bucket.allowed_mime_types @> expected_mime_types
      and existing_bucket.allowed_mime_types <@ expected_mime_types
    )
  then
    raise exception using
      errcode = '55000',
      message = 'Existing profile-avatars bucket configuration does not match required private settings (public=false, file_size_limit=5242880, allowed_mime_types=image/jpeg,image/png,image/webp)';
  end if;
end;
$$;

-- 3. Helper for checking whether a Storage path is currently referenced by any
-- active custom avatar without risking RLS blind spots or policy recursion.
create or replace function private.is_active_profile_avatar(_object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles as profile_row
    where profile_row.avatar_type = 'custom'
      and profile_row.avatar_path = _object_name
  );
$$;

revoke all on function private.is_active_profile_avatar(text) from public, anon, authenticated;
grant execute on function private.is_active_profile_avatar(text) to authenticated;

-- 4. Narrowly scoped Storage RLS policies on profile-avatars.
-- Object naming convention: <user_id>/<uuid>.<jpg|jpeg|png|webp>
--
-- Intentionally NO INSERT policy and NO UPDATE policy for `authenticated`:
-- all uploads must pass through a trusted server-side magic-byte validator.

-- Remove any draft INSERT policy name in case an earlier copy was reviewed/applied manually.
drop policy if exists "Users can upload their own profile avatars" on storage.objects;

-- SELECT is restricted to active custom avatars matching profiles.avatar_path
-- for the current user or their circle peers via existing private.is_circle_peer().
drop policy if exists "Users and circle peers can read active profile avatars" on storage.objects;
create policy "Users and circle peers can read active profile avatars"
on storage.objects for select to authenticated
using (
  bucket_id = 'profile-avatars'
  and exists (
    select 1
    from public.profiles as profile_row
    where profile_row.avatar_type = 'custom'
      and profile_row.avatar_path = name
      and (
        profile_row.id = (select auth.uid())
        or private.is_circle_peer(profile_row.id)
      )
  )
);

-- DELETE allows users to remove ONLY inactive objects inside their own top-level
-- UUID folder. Active avatars referenced by any profile cannot be deleted directly;
-- cleanup becomes permitted immediately after an RPC switches or clears the pointer.
drop policy if exists "Users can delete their own profile avatars" on storage.objects;
drop policy if exists "Users can delete their own inactive profile avatars" on storage.objects;
create policy "Users can delete their own inactive profile avatars"
on storage.objects for delete to authenticated
using (
  bucket_id = 'profile-avatars'
  and pg_catalog.array_length(storage.foldername(name), 1) = 1
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and not private.is_active_profile_avatar(name)
);

-- 5. Lock down direct avatar column updates on public.profiles.
-- In PostgreSQL, revoking column-level UPDATE does NOT override an existing
-- table-level UPDATE grant (from migration 202612270001). Revoke table-level
-- UPDATE first, then grant column-level UPDATE strictly on username so avatar
-- fields (and legacy avatar_url) can only change through controlled RPCs.
-- Existing SELECT grants and RLS policies remain unchanged.
revoke update on public.profiles from anon, authenticated;
grant update (username) on public.profiles to authenticated;

-- 6. SECURITY DEFINER RPCs for controlled avatar state transitions.
-- Storage object deletion is performed by the application AFTER the DB update
-- commits so a profile row is never left pointing at a deleted object.

create or replace function public.set_profile_preset_avatar(p_preset_id text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  profile_row public.profiles%rowtype;
  previous_avatar_path text;
begin
  if current_user_id is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;

  if p_preset_id is null or p_preset_id not in (
    'terracotta-arch',
    'olive-sun',
    'stone-rings',
    'clay-horizon',
    'sage-frame',
    'warm-monogram',
    'linen-crescent',
    'amber-pebble'
  ) then
    raise exception using errcode = '22023', message = 'Invalid avatar preset';
  end if;

  select profile.* into profile_row
  from public.profiles as profile
  where profile.id = current_user_id
  for update;

  if not found then
    raise exception using errcode = '42501', message = 'Profile not found';
  end if;

  if profile_row.avatar_type = 'custom' then
    previous_avatar_path := profile_row.avatar_path;
  end if;

  update public.profiles as profile
  set avatar_type = 'preset',
      avatar_preset_id = p_preset_id,
      avatar_path = null
  where profile.id = current_user_id;

  return previous_avatar_path;
end;
$$;

-- Server-only activation RPC: executable strictly by `service_role` after the
-- trusted server-side uploader verifies real file magic bytes and uploads the
-- verified bytes to `profile-avatars`.
create or replace function public.set_profile_custom_avatar(
  p_user_id uuid,
  p_avatar_path text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile_row public.profiles%rowtype;
  object_mime text;
  object_size bigint;
  path_extension text;
  previous_avatar_path text;
begin
  if p_user_id is null then
    raise exception using errcode = '22023', message = 'Target user ID is required';
  end if;

  if p_avatar_path is null or p_avatar_path !~ (
    '^'
    || p_user_id::text
    || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$'
  ) then
    raise exception using errcode = '22023', message = 'Invalid avatar path';
  end if;

  select coalesce(object_row.metadata ->> 'mimetype', ''),
         case
           when coalesce(object_row.metadata ->> 'size', '') ~ '^[0-9]+$'
             then (object_row.metadata ->> 'size')::bigint
           else null
         end
    into object_mime, object_size
  from storage.objects as object_row
  where object_row.bucket_id = 'profile-avatars'
    and object_row.name = p_avatar_path;

  if not found then
    raise exception using errcode = '22023', message = 'Uploaded avatar object was not found';
  end if;

  if object_size is null or object_size < 1 or object_size > 5242880 then
    raise exception using errcode = '22023', message = 'Avatar file size is outside allowed bounds';
  end if;

  path_extension := pg_catalog.substring(p_avatar_path, '\.([^.]+)$');

  if not (
    (path_extension in ('jpg', 'jpeg') and object_mime = 'image/jpeg')
    or (path_extension = 'png' and object_mime = 'image/png')
    or (path_extension = 'webp' and object_mime = 'image/webp')
  ) then
    raise exception using errcode = '22023', message = 'Avatar file type does not match its extension';
  end if;

  select profile.* into profile_row
  from public.profiles as profile
  where profile.id = p_user_id
  for update;

  if not found then
    raise exception using errcode = '42501', message = 'Profile not found';
  end if;

  -- Never return the newly activated path as a cleanup candidate.
  if profile_row.avatar_type = 'custom'
    and profile_row.avatar_path is distinct from p_avatar_path
  then
    previous_avatar_path := profile_row.avatar_path;
  end if;

  update public.profiles as profile
  set avatar_type = 'custom',
      avatar_path = p_avatar_path,
      avatar_preset_id = null
  where profile.id = p_user_id;

  return previous_avatar_path;
end;
$$;

create or replace function public.clear_profile_avatar()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  profile_row public.profiles%rowtype;
  previous_avatar_path text;
begin
  if current_user_id is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;

  select profile.* into profile_row
  from public.profiles as profile
  where profile.id = current_user_id
  for update;

  if not found then
    raise exception using errcode = '42501', message = 'Profile not found';
  end if;

  if profile_row.avatar_type = 'custom' then
    previous_avatar_path := profile_row.avatar_path;
  end if;

  update public.profiles as profile
  set avatar_type = 'none',
      avatar_preset_id = null,
      avatar_path = null
  where profile.id = current_user_id;

  return previous_avatar_path;
end;
$$;

revoke all on function public.set_profile_preset_avatar(text) from public, anon;
revoke all on function public.clear_profile_avatar() from public, anon;
revoke all on function public.set_profile_custom_avatar(uuid, text) from public, anon, authenticated;

grant execute on function public.set_profile_preset_avatar(text) to authenticated;
grant execute on function public.clear_profile_avatar() to authenticated;
grant execute on function public.set_profile_custom_avatar(uuid, text) to service_role;
