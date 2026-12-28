create or replace function public.list_circle_invitations(p_circle_id uuid)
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
  if (select auth.uid()) is null or not private.is_circle_owner(p_circle_id) then
    raise exception using errcode = '42501', message = 'Only circle owners can view invitations';
  end if;

  return query
  select invitation.id, invitation.created_at, invitation.expires_at, invitation.revoked_at
  from public.invitations as invitation
  where invitation.circle_id = p_circle_id
  order by invitation.created_at desc;
end;
$$;