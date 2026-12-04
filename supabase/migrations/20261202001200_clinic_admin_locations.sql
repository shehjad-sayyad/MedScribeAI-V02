create function public.my_clinic_admin_locations()
returns table(organization_id uuid, organization_name text)
language sql stable security definer set search_path = '' as $$
  select o.id, o.name
  from public.organization_memberships m
  join public.organizations o on o.id=m.organization_id
  where m.user_id=auth.uid() and m.status='active' and public.can_manage_clinic(o.id)
  order by o.name,o.id
$$;
revoke execute on function public.my_clinic_admin_locations() from public,anon;
grant execute on function public.my_clinic_admin_locations() to authenticated;
