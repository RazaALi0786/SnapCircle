-- Least-privilege database keepalive RPC for Vercel Cron.
-- Forward-only migration: does NOT grant service_role access to public.circles
-- or any other application table, and does NOT modify existing RLS policies,
-- Storage policies, tables, or grants.
--
-- DO NOT APPLY AUTOMATICALLY: review and apply manually in Supabase SQL Editor.

create or replace function public.keepalive_ping()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select true;
$$;

revoke all on function public.keepalive_ping() from public, anon, authenticated;
grant execute on function public.keepalive_ping() to service_role;
