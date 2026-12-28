create function public.get_circle_invitation_details(p_token text)
returns table (
  circle_id uuid,
  circle_name text,
  circle_description text,
  owner_username text,
  expires_at timestamptz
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
  select
    circle.id,
    circle.name,
    circle.description,
    owner_profile.username,
    invitation.expires_at
  from public.invitations as invitation
  join public.circles as circle on circle.id = invitation.circle_id
  join public.profiles as owner_profile on owner_profile.id = circle.owner_id
  where invitation.token_hash = extensions.digest(p_token, 'sha256')
    and invitation.revoked_at is null
    and invitation.expires_at > pg_catalog.now();
end;
$$;

revoke all on function public.get_circle_invitation_details(text) from public, anon;
grant execute on function public.get_circle_invitation_details(text) to authenticated;