create table public.media (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles (id) on delete cascade,
  uploader_id uuid not null references public.profiles (id) on delete cascade,
  client_upload_id uuid not null,
  upload_batch_id uuid not null,
  storage_path text not null unique,
  original_filename text not null,
  media_type text not null check (media_type in ('image', 'video')),
  mime_type text not null,
  file_size bigint not null check (file_size > 0),
  width integer,
  height integer,
  duration_seconds numeric(10, 3),
  upload_status text not null default 'uploading'
    check (upload_status in ('uploading', 'completed', 'failed')),
  reservation_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint media_uploader_client_upload_unique unique (uploader_id, client_upload_id),
  constraint media_dimensions_positive check (
    (width is null or width > 0) and (height is null or height > 0)
  ),
  constraint media_duration_nonnegative check (
    duration_seconds is null or duration_seconds >= 0
  ),
  constraint media_file_size_limit check (
    (media_type = 'image' and file_size <= 20971520)
    or (media_type = 'video' and file_size <= 104857600)
  ),
  constraint media_mime_type_allowed check (
    (media_type = 'image' and mime_type in ('image/jpeg', 'image/png', 'image/webp', 'image/heic'))
    or (media_type = 'video' and mime_type in ('video/mp4', 'video/quicktime', 'video/webm'))
  )
);

create index media_circle_status_created_idx
  on public.media (circle_id, upload_status, created_at desc);
create index media_uploader_status_idx
  on public.media (uploader_id, upload_status);
create index media_pending_expiry_idx
  on public.media (reservation_expires_at)
  where upload_status = 'uploading';

create trigger media_set_updated_at
before update on public.media
for each row execute function public.set_updated_at();

alter table public.media enable row level security;
revoke all on public.media from anon, authenticated;
grant select on public.media to authenticated;

create policy "Circle members can read media metadata"
on public.media for select to authenticated
using (private.is_circle_member(circle_id));

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'circle-media',
  'circle-media',
  false,
  104857600,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'video/mp4', 'video/quicktime', 'video/webm']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Circle members and uploaders can read circle media objects" on storage.objects;
create policy "Circle members and uploaders can read circle media objects"
on storage.objects for select to authenticated
using (
  bucket_id = 'circle-media'
  and exists (
    select 1
    from public.media as media_row
    where media_row.storage_path = name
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
);

drop policy if exists "Upload only to owned active media reservations" on storage.objects;
create policy "Upload only to owned active media reservations"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'circle-media'
  and exists (
    select 1
    from public.media as media_row
    where media_row.storage_path = name
      and media_row.uploader_id = (select auth.uid())
      and media_row.upload_status = 'uploading'
      and private.is_circle_member(media_row.circle_id)
      and media_row.reservation_expires_at > pg_catalog.now()
      and coalesce(metadata ->> 'contentLength', metadata ->> 'size') = media_row.file_size::text
      and metadata ->> 'mimetype' = media_row.mime_type
  )
);

drop policy if exists "Authorized users can remove circle media objects" on storage.objects;
create policy "Authorized users can remove circle media objects"
on storage.objects for delete to authenticated
using (
  bucket_id = 'circle-media'
  and exists (
    select 1
    from public.media as media_row
    where media_row.storage_path = name
      and (
        media_row.uploader_id = (select auth.uid())
        or private.is_circle_owner(media_row.circle_id)
      )
  )
);

create table private.media_storage_limits (
  singleton boolean primary key default true check (singleton),
  max_total_bytes bigint not null check (max_total_bytes > 0),
  updated_at timestamptz not null default now()
);

revoke all on private.media_storage_limits from public, anon, authenticated;

insert into private.media_storage_limits (singleton, max_total_bytes)
values (true, 1073741824)
on conflict (singleton) do nothing;

create function private.reconcile_expired_media_uploads()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.media as media_row
  set upload_status = 'failed', reservation_expires_at = null
  where media_row.upload_status = 'uploading'
    and media_row.reservation_expires_at <= pg_catalog.now()
    and not exists (
      select 1
      from storage.objects as object_row
      where object_row.bucket_id = 'circle-media'
        and object_row.name = media_row.storage_path
    );
end;
$$;

create function private.media_usage_for_circle(_circle_id uuid)
returns table (
  circle_used_bytes bigint,
  project_used_bytes bigint,
  project_limit_bytes bigint,
  completed_media_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(
      pg_catalog.sum(media_row.file_size) filter (
        where media_row.circle_id = _circle_id
          and (
            media_row.upload_status = 'completed'
            or media_row.upload_status = 'uploading'
          )
      ),
      0
    )::bigint,
    coalesce(
      pg_catalog.sum(media_row.file_size) filter (
        where media_row.upload_status = 'completed'
          or media_row.upload_status = 'uploading'
      ),
      0
    )::bigint,
    limits.max_total_bytes,
    coalesce(
      pg_catalog.count(*) filter (
        where media_row.circle_id = _circle_id
          and media_row.upload_status = 'completed'
      ),
      0
    )::bigint
  from private.media_storage_limits as limits
  left join public.media as media_row on true
  where limits.singleton = true
  group by limits.max_total_bytes;
$$;

create function public.reserve_media_upload(
  p_circle_id uuid,
  p_client_upload_id uuid,
  p_upload_batch_id uuid,
  p_original_filename text,
  p_media_type text,
  p_mime_type text,
  p_file_size bigint,
  p_width integer default null,
  p_height integer default null,
  p_duration_seconds numeric default null
)
returns table (
  media_id uuid,
  storage_path text,
  upload_status text,
  circle_used_bytes bigint,
  project_used_bytes bigint,
  project_limit_bytes bigint,
  completed_media_count bigint,
  object_ready boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  existing_media public.media%rowtype;
  new_media_id uuid;
  new_storage_path text;
  file_extension text;
  circle_bytes bigint;
  project_bytes bigint;
  project_limit bigint;
  completed_count bigint;
  batch_count bigint;
  object_ready boolean;
begin
  if current_user_id is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;

  if not private.is_circle_member(p_circle_id) then
    raise exception using errcode = '42501', message = 'Circle membership required';
  end if;

  if p_client_upload_id is null or p_upload_batch_id is null then
    raise exception using errcode = '22023', message = 'Upload identifiers are required';
  end if;

  if p_original_filename is null
    or pg_catalog.char_length(pg_catalog.btrim(p_original_filename)) < 1
    or pg_catalog.char_length(p_original_filename) > 255
    or pg_catalog.strpos(p_original_filename, '/') > 0
    or pg_catalog.strpos(p_original_filename, pg_catalog.chr(92)) > 0
    or p_original_filename ~ '[[:cntrl:]]' then
    raise exception using errcode = '22023', message = 'Filename is invalid';
  end if;

  file_extension := pg_catalog.lower(
    pg_catalog.substring(p_original_filename, '\\.([^.]+)$')
  );

  if p_media_type = 'image' then
    if p_file_size is null or p_file_size < 1 or p_file_size > 20971520 then
      raise exception using errcode = '22023', message = 'Images must be 20 MB or smaller';
    end if;
    if not (
      (p_mime_type = 'image/jpeg' and file_extension in ('jpg', 'jpeg'))
      or (p_mime_type = 'image/png' and file_extension = 'png')
      or (p_mime_type = 'image/webp' and file_extension = 'webp')
      or (p_mime_type = 'image/heic' and file_extension = 'heic')
    ) then
      raise exception using errcode = '22023', message = 'Image type is not supported';
    end if;
  elsif p_media_type = 'video' then
    if p_file_size is null or p_file_size < 1 or p_file_size > 104857600 then
      raise exception using errcode = '22023', message = 'Videos must be 100 MB or smaller';
    end if;
    if not (
      (p_mime_type = 'video/mp4' and file_extension = 'mp4')
      or (p_mime_type = 'video/quicktime' and file_extension = 'mov')
      or (p_mime_type = 'video/webm' and file_extension = 'webm')
    ) then
      raise exception using errcode = '22023', message = 'Video type is not supported';
    end if;
  else
    raise exception using errcode = '22023', message = 'Media type is not supported';
  end if;

  if (p_width is not null and p_width < 1)
    or (p_height is not null and p_height < 1)
    or (p_duration_seconds is not null and p_duration_seconds < 0) then
    raise exception using errcode = '22023', message = 'Media metadata is invalid';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(735104321::bigint);
  perform private.reconcile_expired_media_uploads();

  select media_row.* into existing_media
  from public.media as media_row
  where media_row.uploader_id = current_user_id
    and media_row.client_upload_id = p_client_upload_id
  for update;

  if found then
    if existing_media.circle_id <> p_circle_id
      or existing_media.upload_batch_id <> p_upload_batch_id
      or existing_media.file_size <> p_file_size
      or existing_media.mime_type <> p_mime_type
      or existing_media.original_filename <> p_original_filename then
      raise exception using errcode = '22023', message = 'Upload retry metadata did not match';
    end if;

    if existing_media.upload_status = 'failed' then
      if exists (
        select 1
        from storage.objects as object_row
        where object_row.bucket_id = 'circle-media'
          and object_row.name = existing_media.storage_path
      ) then
        raise exception using errcode = '55000', message = 'Remove the previous incomplete object before retrying';
      end if;

      update public.media as media_row
      set upload_status = 'uploading',
          reservation_expires_at = pg_catalog.now() + interval '24 hours'
      where media_row.id = existing_media.id;
      existing_media.upload_status := 'uploading';
    end if;

    select exists (
      select 1
      from storage.objects as object_row
      where object_row.bucket_id = 'circle-media'
        and object_row.name = existing_media.storage_path
        and object_row.metadata ->> 'size' = existing_media.file_size::text
        and object_row.metadata ->> 'mimetype' = existing_media.mime_type
    ) into object_ready;

    select usage.circle_used_bytes, usage.project_used_bytes,
           usage.project_limit_bytes, usage.completed_media_count
    into circle_bytes, project_bytes, project_limit, completed_count
    from private.media_usage_for_circle(p_circle_id) as usage;

    if existing_media.upload_status = 'uploading'
      and project_bytes > project_limit then
      raise exception using errcode = '53100', message = 'Project storage limit would be exceeded';
    end if;

    return query select existing_media.id, existing_media.storage_path,
      existing_media.upload_status, circle_bytes, project_bytes,
      project_limit, completed_count, object_ready;
    return;
  end if;

  select pg_catalog.count(*) into batch_count
  from public.media as media_row
  where media_row.uploader_id = current_user_id
    and media_row.upload_batch_id = p_upload_batch_id;

  if batch_count >= 20 then
    raise exception using errcode = '22023', message = 'An upload batch can contain at most 20 files';
  end if;

  select usage.circle_used_bytes, usage.project_used_bytes,
         usage.project_limit_bytes, usage.completed_media_count
  into circle_bytes, project_bytes, project_limit, completed_count
  from private.media_usage_for_circle(p_circle_id) as usage;

  if project_bytes + p_file_size > project_limit then
    raise exception using errcode = '53100', message = 'Project storage limit would be exceeded';
  end if;

  new_media_id := gen_random_uuid();
  new_storage_path := p_circle_id::text || '/' || new_media_id::text || '/original';

  insert into public.media (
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
    reservation_expires_at
  )
  values (
    new_media_id,
    p_circle_id,
    current_user_id,
    p_client_upload_id,
    p_upload_batch_id,
    new_storage_path,
    p_original_filename,
    p_media_type,
    p_mime_type,
    p_file_size,
    p_width,
    p_height,
    p_duration_seconds,
    'uploading',
    pg_catalog.now() + interval '24 hours'
  );

  select usage.circle_used_bytes, usage.project_used_bytes,
         usage.project_limit_bytes, usage.completed_media_count
  into circle_bytes, project_bytes, project_limit, completed_count
  from private.media_usage_for_circle(p_circle_id) as usage;

  return query select new_media_id, new_storage_path, 'uploading'::text,
    circle_bytes, project_bytes, project_limit, completed_count, false;
end;
$$;

create function public.get_circle_media_usage(p_circle_id uuid)
returns table (
  circle_used_bytes bigint,
  project_used_bytes bigint,
  project_limit_bytes bigint,
  completed_media_count bigint
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null
    or not private.is_circle_member(p_circle_id) then
    raise exception using errcode = '42501', message = 'Circle membership required';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(735104321::bigint);
  perform private.reconcile_expired_media_uploads();

  return query
  select usage.circle_used_bytes, usage.project_used_bytes,
         usage.project_limit_bytes, usage.completed_media_count
  from private.media_usage_for_circle(p_circle_id) as usage;
end;
$$;

create function public.complete_media_upload(p_media_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  media_row public.media%rowtype;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;

  select media.* into media_row
  from public.media as media
  where media.id = p_media_id
  for update;

  if not found or media_row.uploader_id <> (select auth.uid()) then
    raise exception using errcode = '42501', message = 'Upload reservation not found';
  end if;

  if not private.is_circle_member(media_row.circle_id) then
    raise exception using errcode = '42501', message = 'Circle membership required';
  end if;

  if media_row.upload_status = 'completed' then
    return media_row.circle_id;
  end if;

  if media_row.upload_status <> 'uploading'
    then
    raise exception using errcode = '42501', message = 'Upload reservation is no longer active';
  end if;

  if not exists (
    select 1
    from storage.objects as object_row
    where object_row.bucket_id = 'circle-media'
      and object_row.name = media_row.storage_path
      and object_row.metadata ->> 'size' = media_row.file_size::text
      and object_row.metadata ->> 'mimetype' = media_row.mime_type
  ) then
    raise exception using errcode = '22023', message = 'Stored object does not match its reservation';
  end if;

  update public.media as media
  set upload_status = 'completed', reservation_expires_at = null
  where media.id = p_media_id;

  return media_row.circle_id;
end;
$$;

create function public.fail_media_upload(p_media_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  media_row public.media%rowtype;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;

  select media.* into media_row
  from public.media as media
  where media.id = p_media_id
  for update;

  if not found or media_row.uploader_id <> (select auth.uid()) then
    raise exception using errcode = '42501', message = 'Upload reservation not found';
  end if;

  if media_row.upload_status = 'completed' then
    return;
  end if;

  if exists (
    select 1
    from storage.objects as object_row
    where object_row.bucket_id = 'circle-media'
      and object_row.name = media_row.storage_path
  ) then
    raise exception using errcode = '55000', message = 'Remove the stored object before releasing its reservation';
  end if;

  update public.media as media
  set upload_status = 'failed', reservation_expires_at = null
  where media.id = p_media_id;
end;
$$;

revoke all on function private.media_usage_for_circle(uuid) from public, anon, authenticated;
revoke all on function private.reconcile_expired_media_uploads() from public, anon, authenticated;
revoke all on function public.reserve_media_upload(uuid, uuid, uuid, text, text, text, bigint, integer, integer, numeric) from public, anon;
revoke all on function public.get_circle_media_usage(uuid) from public, anon;
revoke all on function public.complete_media_upload(uuid) from public, anon;
revoke all on function public.fail_media_upload(uuid) from public, anon;

grant execute on function public.reserve_media_upload(uuid, uuid, uuid, text, text, text, bigint, integer, integer, numeric) to authenticated;
grant execute on function public.get_circle_media_usage(uuid) to authenticated;
grant execute on function public.complete_media_upload(uuid) to authenticated;
grant execute on function public.fail_media_upload(uuid) to authenticated;

revoke all on function private.media_usage_for_circle(uuid) from public, anon, authenticated;
revoke all on function private.reconcile_expired_media_uploads() from public, anon, authenticated;
revoke all on function public.reserve_media_upload(uuid, uuid, uuid, text, text, text, bigint, integer, integer, numeric) from public, anon;
revoke all on function public.get_circle_media_usage(uuid) from public, anon;
revoke all on function public.complete_media_upload(uuid) from public, anon;
revoke all on function public.fail_media_upload(uuid) from public, anon;

grant execute on function public.reserve_media_upload(uuid, uuid, uuid, text, text, text, bigint, integer, integer, numeric) to authenticated;
grant execute on function public.get_circle_media_usage(uuid) to authenticated;
grant execute on function public.complete_media_upload(uuid) to authenticated;
grant execute on function public.fail_media_upload(uuid) to authenticated;