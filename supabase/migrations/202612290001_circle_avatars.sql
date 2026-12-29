-- Phase G, Step 1: Circle avatar database & security foundation.
-- Forward-only migration; preserves existing public.circles rows, legacy
-- cover_media_id column, RLS SELECT behavior, profile-avatars, and circle-media
-- buckets/policies unchanged.
--
-- UPLOAD ARCHITECTURE:
-- PostgreSQL cannot inspect raw image magic bytes inside Storage objects.
-- Mirroring Phase F (202612280004_profile_avatars.sql):
--   1. NO direct INSERT, UPDATE, or DELETE policies are granted to
--      `authenticated` on `circle-avatars`.
--   2. `public.set_circle_custom_avatar(p_circle_id, p_expected_owner_id, p_avatar_path)` is
--      executable only by `service_role` (never exposed to browser code) so a
--      trusted server-side uploader MUST validate magic bytes and circle
--      ownership BEFORE uploading and activating the avatar.
--   3. Preset selection and clearing use authenticated SECURITY DEFINER RPCs
--      restricted to circle owners via `private.is_circle_owner`.
--   4. Cleanup of superseded/deleted custom avatar objects runs on the server
--      using the admin client strictly after the DB transition commits.
--   5. Direct table INSERT/UPDATE/DELETE on public.circles remain revoked from
--      `anon` and `authenticated` (established in 202612270002_circle_management.sql).

-- 1. Circle avatar state columns and integrity constraints
alter table public.circles
  add column if not exists avatar_type text not null default 'none',
  add column if not exists avatar_preset_id text,
  add column if not exists avatar_path text;

do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'circles_avatar_type_check'
      and conrelid = 'public.circles'::regclass
  ) then
    alter table public.circles
      add constraint circles_avatar_type_check
      check (avatar_type in ('none', 'preset', 'custom'));
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'circles_avatar_preset_id_check'
      and conrelid = 'public.circles'::regclass
  ) then
    alter table public.circles
      add constraint circles_avatar_preset_id_check
      check (
        avatar_preset_id is null
        or avatar_preset_id in (
          'compass-cream',
          'mountain-sage',
          'coastal-horizon',
          'terracotta-ticket',
          'sunlit-arch',
          'linen-atlas',
          'film-frame',
          'olive-emblem'
        )
      );
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'circles_avatar_state_check'
      and conrelid = 'public.circles'::regclass
  ) then
    alter table public.circles
      add constraint circles_avatar_state_check
      check (
        (avatar_type = 'none' and avatar_preset_id is null and avatar_path is null)
        or (avatar_type = 'preset' and avatar_preset_id is not null and avatar_path is null)
        or (avatar_type = 'custom' and avatar_path is not null and avatar_preset_id is null)
      );
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'circles_avatar_path_format_check'
      and conrelid = 'public.circles'::regclass
  ) then
    alter table public.circles
      add constraint circles_avatar_path_format_check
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

-- Ensures two circles can never reference the same Storage object and speeds up
-- active-avatar checks in Storage RLS policies.
create unique index if not exists circles_avatar_path_unique
  on public.circles (avatar_path)
  where avatar_path is not null;

-- 2. Private Storage bucket creation with strict non-destructive conflict verification.
-- Creates `circle-avatars` if absent. If it already exists, verifies its exact
-- security configuration and aborts instead of silently overwriting it.
do $$
declare
  existing_bucket storage.buckets%rowtype;
  expected_mime_types text[] := array['image/jpeg', 'image/png', 'image/webp'];
begin
  select bucket.* into existing_bucket
  from storage.buckets as bucket
  where bucket.id = 'circle-avatars';

  if not found then
    insert into storage.buckets (
      id,
      name,
      public,
      file_size_limit,
      allowed_mime_types
    )
    values (
      'circle-avatars',
      'circle-avatars',
      false,
      5242880,
      expected_mime_types
    );
  elsif existing_bucket.name is distinct from 'circle-avatars'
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
      message = 'Existing circle-avatars bucket configuration does not match required private settings (public=false, file_size_limit=5242880, allowed_mime_types=image/jpeg,image/png,image/webp)';
  end if;
end;
$$;

-- 3. Narrowly scoped Storage RLS policy on circle-avatars.
-- Object naming convention: <circle_id>/<uuid>.<jpg|jpeg|png|webp>
--
-- Intentionally NO INSERT, UPDATE, or DELETE policies for `authenticated`:
-- all uploads and cleanup operations run through trusted server-side code.
-- Note: `objects.name` is explicitly qualified so it is never shadowed by
-- `public.circles.name`.
drop policy if exists "Circle owners and members can read active circle avatars" on storage.objects;
create policy "Circle owners and members can read active circle avatars"
on storage.objects for select to authenticated
using (
  objects.bucket_id = 'circle-avatars'
  and exists (
    select 1
    from public.circles as circle_row
    where circle_row.avatar_type = 'custom'
      and circle_row.avatar_path = objects.name
      and (
        circle_row.owner_id = (select auth.uid())
        or private.is_circle_member(circle_row.id)
      )
  )
);

-- 4. SECURITY DEFINER RPCs for controlled circle avatar state transitions.
-- Each RPC locks the target circle row with FOR UPDATE before changing state
-- and returns any previous custom avatar path for post-commit server cleanup.

create or replace function public.set_circle_preset_avatar(
  p_circle_id uuid,
  p_preset_id text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  circle_row public.circles%rowtype;
  previous_avatar_path text;
begin
  if current_user_id is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;

  if p_circle_id is null then
    raise exception using errcode = '22023', message = 'Circle ID is required';
  end if;

  if p_preset_id is null or p_preset_id not in (
    'compass-cream',
    'mountain-sage',
    'coastal-horizon',
    'terracotta-ticket',
    'sunlit-arch',
    'linen-atlas',
    'film-frame',
    'olive-emblem'
  ) then
    raise exception using errcode = '22023', message = 'Invalid circle avatar preset';
  end if;

  select circle.* into circle_row
  from public.circles as circle
  where circle.id = p_circle_id
  for update;

  if not found
    or circle_row.owner_id is distinct from current_user_id
    or not private.is_circle_owner(p_circle_id)
  then
    raise exception using errcode = '42501', message = 'Only circle owners can update this circle avatar';
  end if;

  if circle_row.avatar_type = 'custom' then
    previous_avatar_path := circle_row.avatar_path;
  end if;

  update public.circles as circle
  set avatar_type = 'preset',
      avatar_preset_id = p_preset_id,
      avatar_path = null
  where circle.id = p_circle_id;

  return previous_avatar_path;
end;
$$;

create or replace function public.clear_circle_avatar(p_circle_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  circle_row public.circles%rowtype;
  previous_avatar_path text;
begin
  if current_user_id is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;

  if p_circle_id is null then
    raise exception using errcode = '22023', message = 'Circle ID is required';
  end if;

  select circle.* into circle_row
  from public.circles as circle
  where circle.id = p_circle_id
  for update;

  if not found
    or circle_row.owner_id is distinct from current_user_id
    or not private.is_circle_owner(p_circle_id)
  then
    raise exception using errcode = '42501', message = 'Only circle owners can remove this circle avatar';
  end if;

  if circle_row.avatar_type = 'custom' then
    previous_avatar_path := circle_row.avatar_path;
  end if;

  update public.circles as circle
  set avatar_type = 'none',
      avatar_preset_id = null,
      avatar_path = null
  where circle.id = p_circle_id;

  return previous_avatar_path;
end;
$$;

-- Server-only activation RPC: executable strictly by `service_role` after the
-- trusted server-side uploader verifies circle ownership and real file magic
-- bytes, then uploads the verified bytes to `circle-avatars`.
create or replace function public.set_circle_custom_avatar(
  p_circle_id uuid,
  p_expected_owner_id uuid,
  p_avatar_path text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  circle_row public.circles%rowtype;
  object_mime text;
  object_size bigint;
  raw_object_size text;
  path_extension text;
  previous_avatar_path text;
begin
  if p_circle_id is null or p_expected_owner_id is null then
    raise exception using errcode = '22023', message = 'Target circle ID and expected owner ID are required';
  end if;

  if p_avatar_path is null or p_avatar_path !~ (
    '^'
    || p_circle_id::text
    || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$'
  ) then
    raise exception using errcode = '22023', message = 'Invalid circle avatar path';
  end if;

  select circle.* into circle_row
  from public.circles as circle
  where circle.id = p_circle_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'Circle not found';
  end if;

  if circle_row.owner_id is distinct from p_expected_owner_id then
    raise exception using errcode = '42501', message = 'Only the current circle owner can update this circle avatar';
  end if;

  select coalesce(object_row.metadata ->> 'mimetype', ''),
         coalesce(
           nullif(object_row.metadata ->> 'size', ''),
           object_row.metadata ->> 'contentLength',
           ''
         )
    into object_mime, raw_object_size
  from storage.objects as object_row
  where object_row.bucket_id = 'circle-avatars'
    and object_row.name = p_avatar_path;

  if not found then
    raise exception using errcode = '22023', message = 'Uploaded circle avatar object was not found';
  end if;

  if raw_object_size ~ '^[0-9]{1,10}$' then
    object_size := raw_object_size::bigint;
  else
    object_size := null;
  end if;

  if object_size is null or object_size < 1 or object_size > 5242880 then
    raise exception using errcode = '22023', message = 'Circle avatar file size is outside allowed bounds';
  end if;

  path_extension := pg_catalog.substring(p_avatar_path, '\.([^.]+)$');

  if not (
    (path_extension in ('jpg', 'jpeg') and object_mime = 'image/jpeg')
    or (path_extension = 'png' and object_mime = 'image/png')
    or (path_extension = 'webp' and object_mime = 'image/webp')
  ) then
    raise exception using errcode = '22023', message = 'Circle avatar file type does not match its extension';
  end if;

  -- Never return the newly activated path as a cleanup candidate.
  if circle_row.avatar_type = 'custom'
    and circle_row.avatar_path is distinct from p_avatar_path
  then
    previous_avatar_path := circle_row.avatar_path;
  end if;

  update public.circles as circle
  set avatar_type = 'custom',
      avatar_path = p_avatar_path,
      avatar_preset_id = null
  where circle.id = p_circle_id;

  return previous_avatar_path;
end;
$$;

revoke all on function public.set_circle_preset_avatar(uuid, text) from public, anon;
revoke all on function public.clear_circle_avatar(uuid) from public, anon;
revoke all on function public.set_circle_custom_avatar(uuid, uuid, text) from public, anon, authenticated;

grant execute on function public.set_circle_preset_avatar(uuid, text) to authenticated;
grant execute on function public.clear_circle_avatar(uuid) to authenticated;
grant execute on function public.set_circle_custom_avatar(uuid, uuid, text) to service_role;
