-- Performance Phase 3, Step 3A (Hardened): Circle media derivative metadata & RPC foundation.
-- Forward-only migration draft; preserves original `storage_path`, upload RPCs,
-- deletion RPC, ordering RPC, quotas, and `circle-media` privacy (`public = false`).
--
-- DO NOT APPLY AUTOMATICALLY: review and approve before running in Supabase.
--
-- ARCHITECTURE:
--   Original: <circle_id>/<media_id>/original      (untouched, download source)
--   Small:    <circle_id>/<media_id>/thumb.webp    (generated server-side via Sharp)
--   Large:    <circle_id>/<media_id>/preview.webp  (generated server-side via Sharp)
--
-- SECURITY & CONCURRENCY MODEL:
--   - Every successful processing claim mints a unique UUID fencing token stored
--     in `public.media.derivative_claim_token`.
--   - `derivative_claim_token` is excluded from `authenticated` column-level
--     SELECT grants so ordinary clients can never read active claim tokens.
--   - Completion and failure RPCs strictly require the active claim token and
--     reject stale/expired workers with SQLSTATE `42501`.
--   - All derivative processing mutations are `service_role`-only SECURITY DEFINER
--     RPCs with `SET search_path = ''` and explicit schema qualification.
--   - Direct table INSERT/UPDATE/DELETE on `public.media` remain revoked from
--     `anon` and `authenticated` (established in 202612270005_media_uploads.sql).
--   - Storage `SELECT` policy on `circle-media` is narrowly extended so circle
--     members can read `thumb.webp` and `preview.webp` ONLY when `upload_status = 'completed'`
--     and `derivative_status = 'ready'`.
--   - Storage `INSERT` and `DELETE` policies are NOT weakened or modified here.
--   - A narrow `BEFORE INSERT` trigger marks new video rows `'unsupported'`
--     without modifying `reserve_media_upload`.

-- 1. Minimal derivative metadata & fencing columns on public.media
alter table public.media
  add column if not exists thumb_path text,
  add column if not exists preview_path text,
  add column if not exists derivative_status text not null default 'pending',
  add column if not exists derivative_attempts smallint not null default 0,
  add column if not exists derivative_error text,
  add column if not exists derivative_claim_token uuid,
  add column if not exists derivative_updated_at timestamptz;

-- Mark pre-existing video rows as unsupported so they never appear in image
-- backfill queues. Existing completed images stay 'pending' (never falsely 'ready').
update public.media
set derivative_status = 'unsupported',
    derivative_claim_token = null,
    thumb_path = null,
    preview_path = null
where media_type = 'video'
  and derivative_status = 'pending';

do $$
begin
  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'media_derivative_status_check'
      and conrelid = 'public.media'::regclass
  ) then
    alter table public.media
      add constraint media_derivative_status_check
      check (
        derivative_status in (
          'pending',
          'processing',
          'ready',
          'failed',
          'unsupported'
        )
      );
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'media_derivative_attempts_check'
      and conrelid = 'public.media'::regclass
  ) then
    alter table public.media
      add constraint media_derivative_attempts_check
      check (derivative_attempts >= 0 and derivative_attempts <= 3);
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'media_derivative_error_code_check'
      and conrelid = 'public.media'::regclass
  ) then
    alter table public.media
      add constraint media_derivative_error_code_check
      check (
        derivative_error is null
        or derivative_error ~ '^[a-z0-9_]{1,64}$'
      );
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'media_thumb_path_format_check'
      and conrelid = 'public.media'::regclass
  ) then
    alter table public.media
      add constraint media_thumb_path_format_check
      check (
        thumb_path is null
        or thumb_path = circle_id::text || '/' || id::text || '/thumb.webp'
      );
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'media_preview_path_format_check'
      and conrelid = 'public.media'::regclass
  ) then
    alter table public.media
      add constraint media_preview_path_format_check
      check (
        preview_path is null
        or preview_path = circle_id::text || '/' || id::text || '/preview.webp'
      );
  end if;

  if not exists (
    select 1
    from pg_catalog.pg_constraint
    where conname = 'media_derivative_state_check'
      and conrelid = 'public.media'::regclass
  ) then
    alter table public.media
      add constraint media_derivative_state_check
      check (
        (
          derivative_status = 'ready'
          and thumb_path is not null
          and preview_path is not null
          and derivative_claim_token is null
        )
        or (
          derivative_status = 'processing'
          and thumb_path is null
          and preview_path is null
          and derivative_claim_token is not null
        )
        or (
          derivative_status in ('pending', 'failed', 'unsupported')
          and thumb_path is null
          and preview_path is null
          and derivative_claim_token is null
        )
      );
  end if;
end;
$$;

-- Restrict authenticated SELECT so `derivative_claim_token` can never be read
-- by ordinary clients. All table-level SELECT must be revoked first because
-- column-level omissions do not override an existing table-level GRANT.
revoke select on public.media from anon, authenticated;
grant select (
  id,
  circle_id,
  uploader_id,
  client_upload_id,
  upload_batch_id,
  storage_path,
  original_filename,
  media_type,
  mime_type,
  file_size,
  width,
  height,
  duration_seconds,
  upload_status,
  reservation_expires_at,
  display_order,
  created_at,
  updated_at,
  thumb_path,
  preview_path,
  derivative_status,
  derivative_attempts,
  derivative_error,
  derivative_updated_at
) on public.media to authenticated;

-- Ensure newly inserted video rows receive `derivative_status = 'unsupported'`
-- without modifying `reserve_media_upload`.
create or replace function private.set_initial_media_derivative_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.media_type = 'video' then
    new.derivative_status := 'unsupported';
    new.derivative_claim_token := null;
    new.thumb_path := null;
    new.preview_path := null;
  end if;
  return new;
end;
$$;

revoke all on function private.set_initial_media_derivative_status() from public, anon, authenticated;

drop trigger if exists media_set_initial_derivative_status on public.media;
create trigger media_set_initial_derivative_status
before insert on public.media
for each row execute function private.set_initial_media_derivative_status();

-- Partial index strictly for eligible backfill/retry image lookups.
create index if not exists media_derivatives_eligible_idx
  on public.media (created_at desc, id desc)
  where upload_status = 'completed'
    and media_type = 'image'
    and derivative_status in ('pending', 'failed');

-- 2. Narrowly scoped Storage SELECT policy extension on circle-media.
-- Existing SELECT policy matches `media_row.storage_path = name` only, which
-- prevents members from reading `thumb.webp` or `preview.webp`.
-- Preserves exact original access rules and adds read access ONLY for ready
-- derivatives belonging to completed media in the caller's circle.
drop policy if exists "Circle members and uploaders can read circle media objects" on storage.objects;
create policy "Circle members and uploaders can read circle media objects"
on storage.objects for select to authenticated
using (
  objects.bucket_id = 'circle-media'
  and exists (
    select 1
    from public.media as media_row
    where (
      (
        media_row.storage_path = objects.name
        and (
          (
            media_row.upload_status = 'completed'
            and private.is_circle_member(media_row.circle_id)
          )
          or (
            media_row.upload_status = 'uploading'
            and media_row.uploader_id = (select auth.uid())
          )
        )
      )
      or (
        media_row.upload_status = 'completed'
        and media_row.derivative_status = 'ready'
        and private.is_circle_member(media_row.circle_id)
        and (
          (media_row.thumb_path is not null and objects.name = media_row.thumb_path)
          or (media_row.preview_path is not null and objects.name = media_row.preview_path)
        )
      )
    )
  )
);

-- 3. Service-role-only RPCs with UUID fencing tokens for safe derivative processing.

create or replace function public.claim_media_for_derivative_processing(
  p_media_id uuid,
  p_stale_after_seconds integer default 120
)
returns table (
  claimed boolean,
  claim_token uuid,
  media_id uuid,
  circle_id uuid,
  storage_path text,
  mime_type text,
  derivative_status text,
  derivative_attempts smallint
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  media_row public.media%rowtype;
  stale_cutoff timestamptz;
  new_claim_token uuid;
begin
  if p_media_id is null then
    raise exception using errcode = '22023', message = 'Media ID is required';
  end if;

  if p_stale_after_seconds is null
    or p_stale_after_seconds < 30
    or p_stale_after_seconds > 3600
  then
    raise exception using errcode = '22023', message = 'Stale window must be between 30 and 3600 seconds';
  end if;

  stale_cutoff := pg_catalog.now() - pg_catalog.make_interval(secs => p_stale_after_seconds);

  select media.* into media_row
  from public.media as media
  where media.id = p_media_id
  for update;

  if not found
    or media_row.upload_status <> 'completed'
    or media_row.media_type <> 'image'
    or media_row.derivative_status in ('ready', 'unsupported')
  then
    return query select
      false,
      null::uuid,
      media_row.id,
      media_row.circle_id,
      null::text,
      null::text,
      media_row.derivative_status,
      media_row.derivative_attempts;
    return;
  end if;

  -- Active unexpired processing claim held by another worker.
  if media_row.derivative_status = 'processing'
    and media_row.derivative_updated_at is not null
    and media_row.derivative_updated_at > stale_cutoff
  then
    return query select
      false,
      null::uuid,
      media_row.id,
      media_row.circle_id,
      null::text,
      null::text,
      media_row.derivative_status,
      media_row.derivative_attempts;
    return;
  end if;

  -- Maximum 3 attempts reached. If a final attempt went stale, clear its
  -- claim token and transition it cleanly to 'failed' so it never stays stuck.
  if media_row.derivative_attempts >= 3 then
    if media_row.derivative_status = 'processing' then
      update public.media as media
      set derivative_status = 'failed',
          derivative_error = 'stale_claim_exhausted',
          derivative_claim_token = null,
          derivative_updated_at = pg_catalog.now()
      where media.id = p_media_id
      returning media.* into media_row;
    end if;

    return query select
      false,
      null::uuid,
      media_row.id,
      media_row.circle_id,
      null::text,
      null::text,
      media_row.derivative_status,
      media_row.derivative_attempts;
    return;
  end if;

  new_claim_token := pg_catalog.gen_random_uuid();

  -- Atomically mints a fresh fencing token, invalidating any prior expired claim.
  update public.media as media
  set derivative_status = 'processing',
      derivative_attempts = media.derivative_attempts + 1,
      derivative_error = null,
      derivative_claim_token = new_claim_token,
      derivative_updated_at = pg_catalog.now()
  where media.id = p_media_id
  returning media.* into media_row;

  return query select
    true,
    new_claim_token,
    media_row.id,
    media_row.circle_id,
    media_row.storage_path,
    media_row.mime_type,
    media_row.derivative_status,
    media_row.derivative_attempts;
end;
$$;

create or replace function public.complete_media_derivative_processing(
  p_media_id uuid,
  p_claim_token uuid,
  p_thumb_path text,
  p_preview_path text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  media_row public.media%rowtype;
  expected_thumb_path text;
  expected_preview_path text;
  thumb_mime text;
  thumb_size_raw text;
  thumb_size bigint;
  preview_mime text;
  preview_size_raw text;
  preview_size bigint;
begin
  if p_media_id is null
    or p_claim_token is null
    or p_thumb_path is null
    or p_preview_path is null
  then
    raise exception using errcode = '22023', message = 'Media ID, claim token, and both derivative paths are required';
  end if;

  select media.* into media_row
  from public.media as media
  where media.id = p_media_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'Media record not found';
  end if;

  if media_row.upload_status <> 'completed' or media_row.media_type <> 'image' then
    raise exception using errcode = '22023', message = 'Only completed images can store derivatives';
  end if;

  -- Strict fencing check: rejects stale/expired workers whose claim token was
  -- replaced or cleared by recovery, completion, or failure.
  if media_row.derivative_status <> 'processing'
    or media_row.derivative_claim_token is distinct from p_claim_token
  then
    raise exception using errcode = '42501', message = 'Derivative claim token is invalid or no longer active';
  end if;

  expected_thumb_path := media_row.circle_id::text || '/' || media_row.id::text || '/thumb.webp';
  expected_preview_path := media_row.circle_id::text || '/' || media_row.id::text || '/preview.webp';

  if p_thumb_path is distinct from expected_thumb_path
    or p_preview_path is distinct from expected_preview_path
  then
    raise exception using errcode = '22023', message = 'Derivative paths do not match expected deterministic paths';
  end if;

  select coalesce(object_row.metadata ->> 'mimetype', ''),
         coalesce(
           nullif(object_row.metadata ->> 'size', ''),
           object_row.metadata ->> 'contentLength',
           ''
         )
    into thumb_mime, thumb_size_raw
  from storage.objects as object_row
  where object_row.bucket_id = 'circle-media'
    and object_row.name = expected_thumb_path;

  if not found then
    raise exception using errcode = '22023', message = 'Uploaded thumbnail object is missing or invalid';
  end if;

  if thumb_size_raw ~ '^[0-9]{1,10}$' then
    thumb_size := thumb_size_raw::bigint;
  else
    thumb_size := null;
  end if;

  if thumb_mime <> 'image/webp'
    or thumb_size is null
    or thumb_size < 1
    or thumb_size > 5242880
  then
    raise exception using errcode = '22023', message = 'Uploaded thumbnail object is missing or invalid';
  end if;

  select coalesce(object_row.metadata ->> 'mimetype', ''),
         coalesce(
           nullif(object_row.metadata ->> 'size', ''),
           object_row.metadata ->> 'contentLength',
           ''
         )
    into preview_mime, preview_size_raw
  from storage.objects as object_row
  where object_row.bucket_id = 'circle-media'
    and object_row.name = expected_preview_path;

  if not found then
    raise exception using errcode = '22023', message = 'Uploaded preview object is missing or invalid';
  end if;

  if preview_size_raw ~ '^[0-9]{1,10}$' then
    preview_size := preview_size_raw::bigint;
  else
    preview_size := null;
  end if;

  if preview_mime <> 'image/webp'
    or preview_size is null
    or preview_size < 1
    or preview_size > 5242880
  then
    raise exception using errcode = '22023', message = 'Uploaded preview object is missing or invalid';
  end if;

  -- Never modifies original `storage_path`, `width`, `height`, or `file_size`.
  update public.media as media
  set thumb_path = expected_thumb_path,
      preview_path = expected_preview_path,
      derivative_status = 'ready',
      derivative_error = null,
      derivative_claim_token = null,
      derivative_updated_at = pg_catalog.now()
  where media.id = p_media_id;
end;
$$;

create or replace function public.record_media_derivative_failure(
  p_media_id uuid,
  p_claim_token uuid,
  p_error_code text,
  p_permanent boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  media_row public.media%rowtype;
begin
  if p_media_id is null or p_claim_token is null then
    raise exception using errcode = '22023', message = 'Media ID and claim token are required';
  end if;

  if p_error_code is null or p_error_code !~ '^[a-z0-9_]{1,64}$' then
    raise exception using errcode = '22023', message = 'Derivative error code is invalid';
  end if;

  select media.* into media_row
  from public.media as media
  where media.id = p_media_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'Media record not found';
  end if;

  if media_row.media_type <> 'image' then
    raise exception using errcode = '22023', message = 'Only images support derivative processing';
  end if;

  -- Strict fencing check: stale/expired workers cannot overwrite a reclaimed or
  -- completed item's status or clear another worker's active claim token.
  if media_row.derivative_status <> 'processing'
    or media_row.derivative_claim_token is distinct from p_claim_token
  then
    raise exception using errcode = '42501', message = 'Derivative claim token is invalid or no longer active';
  end if;

  update public.media as media
  set thumb_path = null,
      preview_path = null,
      derivative_status = case when coalesce(p_permanent, false) then 'unsupported' else 'failed' end,
      derivative_error = p_error_code,
      derivative_claim_token = null,
      derivative_updated_at = pg_catalog.now()
  where media.id = p_media_id;
end;
$$;

create or replace function public.recover_stale_media_derivative_claims(
  p_stale_after_seconds integer default 120,
  p_limit integer default 50
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  stale_cutoff timestamptz;
  recovered_count integer;
begin
  if p_stale_after_seconds is null
    or p_stale_after_seconds < 30
    or p_stale_after_seconds > 3600
  then
    raise exception using errcode = '22023', message = 'Stale window must be between 30 and 3600 seconds';
  end if;

  if p_limit is null or p_limit < 1 or p_limit > 200 then
    raise exception using errcode = '22023', message = 'Limit must be between 1 and 200';
  end if;

  stale_cutoff := pg_catalog.now() - pg_catalog.make_interval(secs => p_stale_after_seconds);

  with stale_rows as (
    select media.id
    from public.media as media
    where media.derivative_status = 'processing'
      and media.media_type = 'image'
      and (
        media.derivative_updated_at is null
        or media.derivative_updated_at <= stale_cutoff
      )
    order by media.derivative_updated_at asc nulls first, media.id asc
    limit p_limit
    for update skip locked
  ),
  updated_rows as (
    update public.media as media
    set derivative_status = case when media.derivative_attempts >= 3 then 'failed' else 'pending' end,
        derivative_error = case
          when media.derivative_attempts >= 3 then 'stale_claim_exhausted'
          else 'stale_claim_recovered'
        end,
        derivative_claim_token = null,
        derivative_updated_at = pg_catalog.now()
    from stale_rows
    where media.id = stale_rows.id
    returning media.id
  )
  select pg_catalog.count(*)::integer into recovered_count
  from updated_rows;

  return coalesce(recovered_count, 0);
end;
$$;

revoke all on function public.claim_media_for_derivative_processing(uuid, integer) from public, anon, authenticated;
revoke all on function public.complete_media_derivative_processing(uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.record_media_derivative_failure(uuid, uuid, text, boolean) from public, anon, authenticated;
revoke all on function public.recover_stale_media_derivative_claims(integer, integer) from public, anon, authenticated;

grant execute on function public.claim_media_for_derivative_processing(uuid, integer) to service_role;
grant execute on function public.complete_media_derivative_processing(uuid, uuid, text, text) to service_role;
grant execute on function public.record_media_derivative_failure(uuid, uuid, text, boolean) to service_role;
grant execute on function public.recover_stale_media_derivative_claims(integer, integer) to service_role;
