create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_length check (char_length(username) between 2 and 32)
);

create unique index profiles_username_lower_unique on public.profiles (lower(username));

create table public.circles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  description text,
  cover_media_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint circles_name_not_empty check (char_length(btrim(name)) > 0)
);

create index circles_owner_id_idx on public.circles (owner_id);

create table public.circle_members (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  constraint circle_members_circle_user_unique unique (circle_id, user_id)
);

create index circle_members_user_id_idx on public.circle_members (user_id);

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger circles_set_updated_at
before update on public.circles
for each row execute function public.set_updated_at();

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, username)
  values (
    new.id,
    coalesce(
      nullif(pg_catalog.btrim(new.raw_user_meta_data ->> 'username'), ''),
      'member_' || pg_catalog.left(new.id::text, 8)
    )
  );
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create function public.is_circle_member(_circle_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.circle_members as member
    where member.circle_id = _circle_id
      and member.user_id = (select auth.uid())
  );
$$;

create function public.is_circle_owner(_circle_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.circles as circle
    where circle.id = _circle_id
      and circle.owner_id = (select auth.uid())
  );
$$;

revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.is_circle_member(uuid) from public, anon;
revoke all on function public.is_circle_owner(uuid) from public, anon;
grant execute on function public.is_circle_member(uuid) to authenticated;
grant execute on function public.is_circle_owner(uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.circles enable row level security;
alter table public.circle_members enable row level security;

revoke all on public.profiles, public.circles, public.circle_members from anon, authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.circles to authenticated;
grant select, insert, update, delete on public.circle_members to authenticated;

create policy "Users can read their own profile"
on public.profiles for select to authenticated
using ((select auth.uid()) = id);

create policy "Users can update their own profile"
on public.profiles for update to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

create policy "Circle owners and members can read circles"
on public.circles for select to authenticated
using (owner_id = (select auth.uid()) or public.is_circle_member(id));

create policy "Users can create circles they own"
on public.circles for insert to authenticated
with check (owner_id = (select auth.uid()));

create policy "Circle owners can update their circles"
on public.circles for update to authenticated
using (owner_id = (select auth.uid()))
with check (owner_id = (select auth.uid()));

create policy "Circle owners can delete their circles"
on public.circles for delete to authenticated
using (owner_id = (select auth.uid()));

create policy "Members can read circle memberships"
on public.circle_members for select to authenticated
using (
  user_id = (select auth.uid())
  or public.is_circle_member(circle_id)
  or public.is_circle_owner(circle_id)
);

create policy "Circle owners can add memberships"
on public.circle_members for insert to authenticated
with check (
  public.is_circle_owner(circle_id)
  and (role = 'member' or (role = 'owner' and user_id = (select auth.uid())))
);

create policy "Circle owners can update memberships"
on public.circle_members for update to authenticated
using (public.is_circle_owner(circle_id))
with check (
  public.is_circle_owner(circle_id)
  and (role = 'member' or (role = 'owner' and user_id = (select auth.uid())))
);

create policy "Owners can remove memberships and members can leave"
on public.circle_members for delete to authenticated
using (public.is_circle_owner(circle_id) or user_id = (select auth.uid()));