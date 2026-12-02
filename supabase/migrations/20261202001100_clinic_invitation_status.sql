create function public.clinic_invitation_directory(target uuid)
returns table(id uuid, email text, role_id uuid, status text, expires_at timestamptz, pending_total bigint)
language sql stable security invoker set search_path = '' as $$
  select i.id, i.email, i.role_id,
    case when i.status = 'pending' and i.expires_at <= now() then 'expired' else i.status end,
    i.expires_at,
    count(*) filter (where i.status = 'pending' and i.expires_at > now()) over ()
  from public.clinic_invitations i
  where i.organization_id = target
  order by i.created_at desc, i.id
  limit 100
$$;
revoke execute on function public.clinic_invitation_directory(uuid) from public, anon;
grant execute on function public.clinic_invitation_directory(uuid) to authenticated;
