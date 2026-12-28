-- Tighten storage object DELETE policy on circle-media:
-- - Completed media: circle owners only.
-- - Uploading / failed media: uploader or circle owner (preserves cancel/cleanup).
drop policy if exists "Authorized users can remove circle media objects"
on storage.objects;

create policy "Authorized users can remove circle media objects"
on storage.objects for delete to authenticated
using (
  bucket_id = 'circle-media'
  and exists (
    select 1
    from public.media as media_row
    where media_row.storage_path = name
      and (
        private.is_circle_owner(media_row.circle_id)
        or (
          media_row.upload_status in ('uploading', 'failed')
          and media_row.uploader_id = (select auth.uid())
        )
      )
  )
);

-- Owner-only RPC to delete a completed media database record after its
-- corresponding Storage object has been removed.
create or replace function public.delete_circle_media(p_media_id uuid)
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

  if not found or not private.is_circle_owner(media_row.circle_id) then
    raise exception using errcode = '42501', message = 'Only circle owners can delete media';
  end if;

  if media_row.upload_status <> 'completed' then
    raise exception using errcode = '22023', message = 'Only completed media can be deleted';
  end if;

  if exists (
    select 1
    from storage.objects as object_row
    where object_row.bucket_id = 'circle-media'
      and object_row.name = media_row.storage_path
  ) then
    raise exception using errcode = '55000', message = 'Remove the stored object before deleting its media record';
  end if;

  update public.circles as circle
  set cover_media_id = null
  where circle.id = media_row.circle_id
    and circle.cover_media_id = p_media_id;

  delete from public.media as media
  where media.id = p_media_id;

  return media_row.circle_id;
end;
$$;

revoke all on function public.delete_circle_media(uuid) from public, anon;
grant execute on function public.delete_circle_media(uuid) to authenticated;
