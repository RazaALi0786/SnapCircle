-- Performance Phase 2: Batched dashboard circle summaries RPC.
-- Forward-only migration; does NOT modify any existing tables, columns,
-- RLS policies, Storage buckets, or previously applied migrations.
--
-- DESIGN & SECURITY MODEL:
--   - Uses `SECURITY INVOKER` (NOT `SECURITY DEFINER`), so all existing RLS
--     policies on `public.circles`, `public.circle_members`, and `public.media`
--     remain 100% enforced for the calling `authenticated` user.
--   - Uses `SET search_path = ''` and fully qualified object/function names.
--   - Returns metadata only (`circle_id`, `member_count`,
--     `completed_media_count`, up to 4 `preview_media_ids`, `has_video`).
--   - Does NOT expose internal Storage paths from the RPC contract; the Next.js
--     server resolves `preview_media_ids` to storage paths in one batched query
--     and signs them through the cookie-authenticated Supabase client without
--     ever sending raw storage paths to Client Components.
--   - Does NOT silently truncate circles for users with > 24 circles.
--   - Reuses existing indexes (no speculative indexes added):
--       * `public.circles` PK + `circles_owner_id_idx`
--       * `public.circle_members` unique `(circle_id, user_id)`
--       * `public.media` `media_circle_status_created_idx (circle_id, upload_status, created_at desc)`
--
-- DO NOT APPLY AUTOMATICALLY: review and approve before running in Supabase.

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
        order by media_row.created_at desc, media_row.id desc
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
