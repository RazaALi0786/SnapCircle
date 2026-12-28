-- Add optional per-circle display ordering to completed media records.
-- NULL means no manual position assigned yet (sorted after ordered items by created_at desc).
alter table public.media
  add column if not exists display_order integer;

alter table public.media
  drop constraint if exists media_display_order_nonnegative;

alter table public.media
  add constraint media_display_order_nonnegative
  check (display_order is null or display_order >= 0);

create index if not exists media_circle_custom_order_idx
  on public.media (circle_id, display_order asc nulls last, created_at desc)
  where upload_status = 'completed';

-- Atomic owner-only RPC to persist custom ordering for completed media in a circle.
-- Switching between Recent and Custom views in the UI never clears display_order.
create or replace function public.save_circle_media_order(
  p_circle_id uuid,
  p_media_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_count integer;
  distinct_count integer;
  valid_count integer;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;

  if p_circle_id is null or not private.is_circle_owner(p_circle_id) then
    raise exception using errcode = '42501', message = 'Only circle owners can reorder media';
  end if;

  requested_count := pg_catalog.coalesce(pg_catalog.array_length(p_media_ids, 1), 0);
  if requested_count < 1 then
    raise exception using errcode = '22023', message = 'At least one media item is required';
  end if;

  if requested_count > 200 then
    raise exception using errcode = '22023', message = 'Too many media items in one reorder request';
  end if;

  select pg_catalog.count(distinct item_id)::integer
  into distinct_count
  from pg_catalog.unnest(p_media_ids) as item_id
  where item_id is not null;

  if distinct_count <> requested_count then
    raise exception using errcode = '22023', message = 'Media order list contains invalid or duplicate identifiers';
  end if;

  -- Lock matching rows in this circle and confirm every ID belongs to it and is completed.
  perform 1
  from public.media as media_row
  where media_row.circle_id = p_circle_id
    and media_row.upload_status = 'completed'
    and media_row.id = any(p_media_ids)
  for update;

  select pg_catalog.count(*)::integer
  into valid_count
  from public.media as media_row
  where media_row.circle_id = p_circle_id
    and media_row.upload_status = 'completed'
    and media_row.id = any(p_media_ids);

  if valid_count <> requested_count then
    raise exception using errcode = '22023', message = 'All reordered items must be completed media in this circle';
  end if;

  update public.media as media_row
  set display_order = ordered.position::integer - 1
  from pg_catalog.unnest(p_media_ids) with ordinality as ordered(media_id, position)
  where media_row.id = ordered.media_id
    and media_row.circle_id = p_circle_id
    and media_row.upload_status = 'completed';
end;
$$;

revoke all on function public.save_circle_media_order(uuid, uuid[]) from public, anon;
grant execute on function public.save_circle_media_order(uuid, uuid[]) to authenticated;
