-- Performance Phase 3, Step 3C.1: Atomic queue-claim RPC for automated and
-- backfill media derivative processing.
--
-- Forward-only migration: preserves all existing tables, columns, constraints,
-- indexes, RLS policies, Storage policies, and RPCs from earlier migrations.
--
-- DO NOT APPLY AUTOMATICALLY: review and approve before running in Supabase.
-- Does NOT enable extensions or create cron jobs.
--
-- ELIGIBILITY & BACKOFF MODEL:
--   - Only rows with upload_status = 'completed', media_type = 'image', and
--     derivative_attempts < 3 are eligible.
--   - 'pending': immediately eligible.
--   - 'failed': eligible after attempt-specific cooldown from derivative_updated_at
--       attempt 1 -> p_retry_delay_1_seconds (default 120s / 2 min)
--       attempt 2 -> p_retry_delay_2_seconds (default 900s / 15 min)
--       (defensive fallback: attempt 0 -> immediately eligible)
--   - 'processing': reclaimable only when stale (derivative_updated_at is null
--     or <= now() - p_stale_after_seconds, default 120s).
--   - Excludes uploading/failed uploads, videos, 'ready', 'unsupported', active
--     unexpired 'processing' claims, and exhausted rows (derivative_attempts >= 3).
--   - Uses FOR UPDATE SKIP LOCKED so concurrent workers never claim the same row.
--   - Mints a fresh UUID fencing token (`derivative_claim_token`) compatible with
--     existing `complete_media_derivative_processing` and
--     `record_media_derivative_failure` RPCs.
--   - `remaining_eligible` counts rows currently claimable RIGHT NOW (after
--     this call's claim is applied), excluding rows in cooldown, active claims,
--     and exhausted rows.

create or replace function public.claim_next_media_for_derivative_processing(
  p_stale_after_seconds integer default 120,
  p_retry_delay_1_seconds integer default 120,
  p_retry_delay_2_seconds integer default 900
)
returns table (
  claimed boolean,
  claim_token uuid,
  media_id uuid,
  circle_id uuid,
  storage_path text,
  mime_type text,
  derivative_status text,
  derivative_attempts smallint,
  remaining_eligible integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  now_ts timestamptz;
  stale_cutoff timestamptz;
  retry_cutoff_1 timestamptz;
  retry_cutoff_2 timestamptz;
  new_claim_token uuid;
  media_row public.media%rowtype;
  did_claim boolean := false;
  eligible_remaining integer := 0;
begin
  if p_stale_after_seconds is null
    or p_stale_after_seconds < 30
    or p_stale_after_seconds > 3600
  then
    raise exception using errcode = '22023', message = 'Stale window must be between 30 and 3600 seconds';
  end if;

  if p_retry_delay_1_seconds is null
    or p_retry_delay_1_seconds < 0
    or p_retry_delay_1_seconds > 86400
  then
    raise exception using errcode = '22023', message = 'Retry delay 1 must be between 0 and 86400 seconds';
  end if;

  if p_retry_delay_2_seconds is null
    or p_retry_delay_2_seconds < 0
    or p_retry_delay_2_seconds > 86400
  then
    raise exception using errcode = '22023', message = 'Retry delay 2 must be between 0 and 86400 seconds';
  end if;

  now_ts := pg_catalog.now();
  stale_cutoff := now_ts - pg_catalog.make_interval(secs => p_stale_after_seconds);
  retry_cutoff_1 := now_ts - pg_catalog.make_interval(secs => p_retry_delay_1_seconds);
  retry_cutoff_2 := now_ts - pg_catalog.make_interval(secs => p_retry_delay_2_seconds);
  new_claim_token := pg_catalog.gen_random_uuid();

  -- Atomically select and lock at most one eligible row. SKIP LOCKED ensures
  -- overlapping workers advance to distinct rows or return idle instead of
  -- blocking or claiming duplicates.
  with candidate as (
    select media.id
    from public.media as media
    where media.upload_status = 'completed'
      and media.media_type = 'image'
      and media.derivative_attempts < 3
      and (
        media.derivative_status = 'pending'
        or (
          media.derivative_status = 'failed'
          and (
            media.derivative_attempts = 0
            or (
              media.derivative_attempts = 1
              and (
                media.derivative_updated_at is null
                or media.derivative_updated_at <= retry_cutoff_1
              )
            )
            or (
              media.derivative_attempts = 2
              and (
                media.derivative_updated_at is null
                or media.derivative_updated_at <= retry_cutoff_2
              )
            )
          )
        )
        or (
          media.derivative_status = 'processing'
          and (
            media.derivative_updated_at is null
            or media.derivative_updated_at <= stale_cutoff
          )
        )
      )
    order by
      case
        when media.derivative_status = 'pending' then 0
        when media.derivative_status = 'processing' then 1
        else 2
      end asc,
      media.created_at desc,
      media.id desc
    limit 1
    for update skip locked
  )
  update public.media as media
  set derivative_status = 'processing',
      derivative_attempts = media.derivative_attempts + 1,
      derivative_error = null,
      derivative_claim_token = new_claim_token,
      derivative_updated_at = now_ts
  from candidate
  where media.id = candidate.id
  returning media.* into media_row;

  did_claim := found;

  -- Count rows still claimable right now (excludes the row just claimed above,
  -- rows waiting out cooldown, active unexpired claims, and exhausted rows).
  select pg_catalog.count(*)::integer
    into eligible_remaining
  from public.media as media
  where media.upload_status = 'completed'
    and media.media_type = 'image'
    and media.derivative_attempts < 3
    and (
      media.derivative_status = 'pending'
      or (
        media.derivative_status = 'failed'
        and (
          media.derivative_attempts = 0
          or (
            media.derivative_attempts = 1
            and (
              media.derivative_updated_at is null
              or media.derivative_updated_at <= retry_cutoff_1
            )
          )
          or (
            media.derivative_attempts = 2
            and (
              media.derivative_updated_at is null
              or media.derivative_updated_at <= retry_cutoff_2
            )
          )
        )
      )
      or (
        media.derivative_status = 'processing'
        and (
          media.derivative_updated_at is null
          or media.derivative_updated_at <= stale_cutoff
        )
      )
    );

  if not did_claim then
    return query select
      false,
      null::uuid,
      null::uuid,
      null::uuid,
      null::text,
      null::text,
      null::text,
      null::smallint,
      coalesce(eligible_remaining, 0);
    return;
  end if;

  return query select
    true,
    new_claim_token,
    media_row.id,
    media_row.circle_id,
    media_row.storage_path,
    media_row.mime_type,
    media_row.derivative_status,
    media_row.derivative_attempts,
    coalesce(eligible_remaining, 0);
end;
$$;

revoke all on function public.claim_next_media_for_derivative_processing(integer, integer, integer) from public, anon, authenticated;
grant execute on function public.claim_next_media_for_derivative_processing(integer, integer, integer) to service_role;
