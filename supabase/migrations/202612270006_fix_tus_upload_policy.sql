drop policy if exists "Upload only to owned active media reservations"
on storage.objects;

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