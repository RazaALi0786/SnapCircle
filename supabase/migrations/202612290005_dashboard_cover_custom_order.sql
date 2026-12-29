-- Performance Phase 3 / Batch A: Align dashboard cover preview ordering with
-- the circle gallery's custom ordering semantics.
--
-- Forward-only migration: replaces public.get_dashboard_circle_summaries
-- (originally introduced in 202612290002_dashboard_circle_summaries_rpc.sql,
-- which has already been applied to Supabase — do NOT edit or rerun 002).
--
-- Change:
--   In ranked_images, order completed images by:
--     media_row.display_order asc nulls last,
--     media_row.created_at desc,
--     media_row.id desc
--
-- Preserves:
--   - Exact function signature and return table columns
--   - SECURITY INVOKER, STABLE, SET search_path = ''
--   - Existing RLS enforcement and grants/revokes (authenticated only)
--   - Exact member counts, completed media counts, has_video, and no raw paths
--
-- DO NOT APPLY AUTOMATICALLY: review and apply in Supabase SQL Editor.

create or replace function public.get_dashboard_circle_summaries(
  p_circle_ids uuid[] default null
)
returns table (
  circle_id uuid,
  member_count bigint,
  completed_media_count bigint,
  preview_media_ids uuid[],
  has_video boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  with accessible_circles as (
    select circle.id, circle.created_at
    from public.circles as circle
    where (
      p_circle_ids is null
      or circle.id = any(p_circle_ids)
    )
  ),
  member_totals as (
    select
      member.circle_id,
      pg_catalog.count(member.user_id)::bigint as member_count
    from accessible_circles as ac
    join public.circle_members as member
      on member.circle_id = ac.id
    group by member.circle_id
  ),
  media_totals as (
    select
      media_row.circle_id,
      pg_catalog.count(*)::bigint as completed_media_count,
      coalesce(pg_catalog.bool_or(media_row.media_type = 'video'), false) as has_video
    from accessible_circles as ac
    join public.media as media_row
      on media_row.circle_id = ac.id
     and media_row.upload_status = 'completed'
    group by media_row.circle_id
  ),
  ranked_images as (
    select
      media_row.circle_id,
      media_row.id as media_id,
      pg_catalog.row_number() over (
        partition by media_row.circle_id
        order by
          media_row.display_order asc nulls last,
          media_row.created_at desc,
          media_row.id desc
      ) as image_rank
    from accessible_circles as ac
    join public.media as media_row
      on media_row.circle_id = ac.id
     and media_row.upload_status = 'completed'
     and media_row.media_type = 'image'
  ),
  cover_previews as (
    select
      ri.circle_id,
      pg_catalog.array_agg(ri.media_id order by ri.image_rank asc) as preview_media_ids
    from ranked_images as ri
    where ri.image_rank <= 4
    group by ri.circle_id
  )
  select
    ac.id as circle_id,
    coalesce(mt.member_count, 0)::bigint as member_count,
    coalesce(med.completed_media_count, 0)::bigint as completed_media_count,
    coalesce(cp.preview_media_ids, array[]::uuid[]) as preview_media_ids,
    coalesce(med.has_video, false) as has_video
  from accessible_circles as ac
  left join member_totals as mt on mt.circle_id = ac.id
  left join media_totals as med on med.circle_id = ac.id
  left join cover_previews as cp on cp.circle_id = ac.id
  order by ac.created_at desc, ac.id desc;
$$;

revoke all on function public.get_dashboard_circle_summaries(uuid[]) from public, anon;
grant execute on function public.get_dashboard_circle_summaries(uuid[]) to authenticated;
