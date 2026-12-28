create extension if not exists pgcrypto with schema extensions;

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  token_hash bytea not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  constraint invitations_expiry_after_creation check (expires_at > created_at)
);

create index invitations_circle_id_idx on public.invitations (circle_id);
create index invitations_active_expiry_idx on public.invitations (expires_at)
where revoked_at is null;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

alter function public.is_circle_member(uuid) set schema private;
alter function public.is_circle_owner(uuid) set schema private;

revoke all on function private.is_circle_member(uuid) from public, anon, authenticated;
revoke all on function private.is_circle_owner(uuid) from public, anon, authenticated;
grant execute on function private.is_circle_member(uuid) to authenticated;
grant execute on function private.is_circle_owner(uuid) to authenticated;

create function private.is_circle_peer(_target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.circle_members as current_member
    join public.circle_members as target_member
      on target_member.circle_id = current_member.circle_id
    where current_member.user_id = (select auth.uid())
      and target_member.user_id = _target_user_id
  );
$$;

drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own or circle peers profiles"
on public.profiles for select to authenticated
using (id = (select auth.uid()) or private.is_circle_peer(id));

drop policy if exists "Users can create circles they own" on public.circles;
drop policy if exists "Circle owners can update their circles" on public.circles;
drop policy if exists "Circle owners can delete their circles" on public.circles;
drop policy if exists "Circle owners can add memberships" on public.circle_members;
drop policy if exists "Circle owners can update memberships" on public.circle_members;
drop policy if exists "Owners can remove memberships and members can leave" on public.circle_members;

revoke insert, update, delete on public.circles from anon, authenticated;
revoke insert, update, delete on public.circle_members from anon, authenticated;
grant select on public.circles, public.circle_members to authenticated;

alter table public.invitations enable row level security;
revoke all on public.invitations from anon, authenticated;

create function public.create_circle(p_name text, p_description text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  new_circle_id uuid;
  clean_name text := pg_catalog.btrim(p_name);
  clean_description text := nullif(pg_catalog.btrim(p_description), '');
begin
  if current_user_id is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;

  if clean_name is null or pg_catalog.char_length(clean_name) < 3 or pg_catalog.char_length(clean_name) > 80 then
    raise exception using errcode = '22023', message = 'Circle name must be between 3 and 80 characters';
  end if;

  if clean_description is not null and pg_catalog.char_length(clean_description) > 500 then
    raise exception using errcode = '22023', message = 'Description must be 500 characters or fewer';
  end if;

  insert into public.circles (owner_id, name, description)
  values (current_user_id, clean_name, clean_description)
  returning id into new_circle_id;

  insert into public.circle_members (circle_id, user_id, role)
  values (new_circle_id, current_user_id, 'owner');

  return new_circle_id;
end;
$$;

create function public.update_circle(
  p_circle_id uuid,
  p_name text,
  p_description text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_name text := pg_catalog.btrim(p_name);
  clean_description text := nullif(pg_catalog.btrim(p_description), '');
begin
  if (select auth.uid()) is null or not private.is_circle_owner(p_circle_id) then
    raise exception using errcode = '42501', message = 'Only circle owners can update this circle';
  end if;

  if clean_name is null or pg_catalog.char_length(clean_name) < 3 or pg_catalog.char_length(clean_name) > 80 then
    raise exception using errcode = '22023', message = 'Circle name must be between 3 and 80 characters';
  end if;

  if clean_description is not null and pg_catalog.char_length(clean_description) > 500 then
    raise exception using errcode = '22023', message = 'Description must be 500 characters or fewer';
  end if;

  update public.circles
  set name = clean_name, description = clean_description
  where id = p_circle_id;
end;
$$;

create function public.delete_circle(p_circle_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.is_circle_owner(p_circle_id) then
    raise exception using errcode = '42501', message = 'Only circle owners can delete this circle';
  end if;

  delete from public.circles where id = p_circle_id;
end;
$$;

insert into public.circle_members (circle_id, user_id, role)
select circle.id, circle.owner_id, 'owner'
from public.circles as circle
on conflict (circle_id, user_id) do update set role = 'owner';

create function public.create_circle_invitation(
  p_circle_id uuid,
  p_expires_in_hours integer default 168
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  raw_token text;
begin
  if (select auth.uid()) is null or not private.is_circle_owner(p_circle_id) then
    raise exception using errcode = '42501', message = 'Only circle owners can create invitations';
  end if;

  if p_expires_in_hours is null or p_expires_in_hours < 1 or p_expires_in_hours > 720 then
    raise exception using errcode = '22023', message = 'Invitation expiry must be between 1 hour and 30 days';
  end if;

  raw_token := pg_catalog.encode(extensions.gen_random_bytes(32), 'hex');

  insert into public.invitations (circle_id, created_by, token_hash, expires_at)
  values (
    p_circle_id,
    (select auth.uid()),
    extensions.digest(raw_token, 'sha256'),
    pg_catalog.now() + pg_catalog.make_interval(hours => p_expires_in_hours)
  );

  return raw_token;
end;
$$;

create function public.list_circle_invitations(p_circle_id uuid)
returns table (
  invitation_id uuid,
  created_at timestamptz,
  expires_at timestamptz,
  revoked_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not public.is_circle_owner(p_circle_id) then
    raise exception using errcode = '42501', message = 'Only circle owners can view invitations';
  end if;

  return query
  select invitation.id, invitation.created_at, invitation.expires_at, invitation.revoked_at
  from public.invitations as invitation
  where invitation.circle_id = p_circle_id
  order by invitation.created_at desc;
end;
$$;

create function public.revoke_circle_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  invitation_circle_id uuid;
begin
  select invitation.circle_id into invitation_circle_id
  from public.invitations as invitation
  where invitation.id = p_invitation_id;

  if invitation_circle_id is null or not private.is_circle_owner(invitation_circle_id) then
    raise exception using errcode = '42501', message = 'Only circle owners can revoke this invitation';
  end if;

  update public.invitations
  set revoked_at = coalesce(revoked_at, pg_catalog.now())
  where id = p_invitation_id;
end;
$$;

create function public.get_circle_invitation(p_token text)
returns table (
  circle_id uuid,
  circle_name text,
  circle_description text,
  owner_username text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;

  if p_token is null or pg_catalog.char_length(p_token) <> 64 then
    return;
  end if;

  return query
  select circle.id, circle.name, circle.description, owner_profile.username
  from public.invitations as invitation
  join public.circles as circle on circle.id = invitation.circle_id
  join public.profiles as owner_profile on owner_profile.id = circle.owner_id
  where invitation.token_hash = extensions.digest(p_token, 'sha256')
    and invitation.revoked_at is null
    and invitation.expires_at > pg_catalog.now();
end;
$$;

create function public.accept_circle_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  invitation_circle_id uuid;
  invitation_expires_at timestamptz;
begin
  if current_user_id is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;

  if p_token is null or pg_catalog.char_length(p_token) <> 64 then
    raise exception using errcode = '22023', message = 'Invitation is invalid or expired';
  end if;

  select invitation.circle_id, invitation.expires_at
  into invitation_circle_id, invitation_expires_at
  from public.invitations as invitation
  where invitation.token_hash = extensions.digest(p_token, 'sha256')
    and invitation.revoked_at is null
    and invitation.expires_at > pg_catalog.now()
  for update;

  if invitation_circle_id is null or invitation_expires_at <= pg_catalog.clock_timestamp() then
    raise exception using errcode = '22023', message = 'Invitation is invalid, expired, or revoked';
  end if;

  insert into public.circle_members (circle_id, user_id, role)
  values (invitation_circle_id, current_user_id, 'member')
  on conflict (circle_id, user_id) do nothing;

  return invitation_circle_id;
end;
$$;

create function public.remove_circle_member(p_circle_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  circle_owner_id uuid;
begin
  if (select auth.uid()) is null or not private.is_circle_owner(p_circle_id) then
    raise exception using errcode = '42501', message = 'Only circle owners can remove members';
  end if;

  select circle.owner_id into circle_owner_id
  from public.circles as circle
  where circle.id = p_circle_id;

  if p_user_id = circle_owner_id then
    raise exception using errcode = '42501', message = 'The circle owner cannot be removed';
  end if;

  delete from public.circle_members
  where circle_id = p_circle_id and user_id = p_user_id;

  if not found then
    raise exception using errcode = 'P0002', message = 'Circle member not found';
  end if;
end;
$$;

create function public.get_circle_member_counts(p_circle_ids uuid[])
returns table (circle_id uuid, member_count bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;

  return query
  select circle.id, pg_catalog.count(member.user_id)
  from public.circles as circle
  join public.circle_members as member on member.circle_id = circle.id
  where circle.id = any(coalesce(p_circle_ids, array[]::uuid[]))
    and (circle.owner_id = (select auth.uid()) or private.is_circle_member(circle.id))
  group by circle.id;
end;
$$;

revoke all on function private.is_circle_peer(uuid) from public, anon, authenticated;
revoke all on function public.create_circle(text, text) from public, anon;
revoke all on function public.update_circle(uuid, text, text) from public, anon;
revoke all on function public.delete_circle(uuid) from public, anon;
revoke all on function public.create_circle_invitation(uuid, integer) from public, anon;
revoke all on function public.list_circle_invitations(uuid) from public, anon;
revoke all on function public.revoke_circle_invitation(uuid) from public, anon;
revoke all on function public.get_circle_invitation(text) from public, anon;
revoke all on function public.accept_circle_invitation(text) from public, anon;
revoke all on function public.remove_circle_member(uuid, uuid) from public, anon;
revoke all on function public.get_circle_member_counts(uuid[]) from public, anon;

grant execute on function private.is_circle_peer(uuid) to authenticated;
grant execute on function public.create_circle(text, text) to authenticated;
grant execute on function public.update_circle(uuid, text, text) to authenticated;
grant execute on function public.delete_circle(uuid) to authenticated;
grant execute on function public.create_circle_invitation(uuid, integer) to authenticated;
grant execute on function public.list_circle_invitations(uuid) to authenticated;
grant execute on function public.revoke_circle_invitation(uuid) to authenticated;
grant execute on function public.get_circle_invitation(text) to authenticated;
grant execute on function public.accept_circle_invitation(text) to authenticated;
grant execute on function public.remove_circle_member(uuid, uuid) to authenticated;
grant execute on function public.get_circle_member_counts(uuid[]) to authenticated;