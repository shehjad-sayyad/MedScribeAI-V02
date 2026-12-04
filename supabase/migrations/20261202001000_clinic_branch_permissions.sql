create or replace function public.has_organization_permission(target_organization uuid, requested_permission text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_memberships m
    join public.organizations o on o.id = m.organization_id
    join public.organization_role_permissions p on p.organization_id = m.organization_id and p.role_id = m.role_id
    where m.user_id = auth.uid() and m.status = 'active' and o.status = 'active' and m.branch_id is null
      and m.organization_id = target_organization and p.permission_code = requested_permission
  )
$$;

create function public.has_clinic_branch_permission(target uuid, branch uuid, requested_permission text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_memberships m
    join public.organizations o on o.id = m.organization_id
    join public.clinic_branches b on b.organization_id = m.organization_id and b.id = branch and b.active
    join public.organization_role_permissions p on p.organization_id = m.organization_id and p.role_id = m.role_id
    where m.user_id = auth.uid() and m.status = 'active' and o.status = 'active' and o.clinic_workspace_enabled
      and m.organization_id = target and (m.branch_id is null or m.branch_id = branch) and p.permission_code = requested_permission
  )
$$;
revoke execute on function public.has_clinic_branch_permission(uuid,uuid,text) from public, anon;
grant execute on function public.has_clinic_branch_permission(uuid,uuid,text) to authenticated;
