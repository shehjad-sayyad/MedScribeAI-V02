create table public.platform_operators (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.platform_onboarding_audit (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  request_id uuid not null,
  organization_id uuid references public.organizations(id) on delete set null,
  decision text not null check (decision in ('approved', 'declined')),
  created_at timestamptz not null default now()
);

alter table public.platform_operators enable row level security;
alter table public.platform_onboarding_audit enable row level security;
revoke all on public.platform_operators, public.platform_onboarding_audit from anon, authenticated;

create function public.is_platform_operator()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.platform_operators
    where user_id = (select auth.uid())
  )
$$;

create function public.can_review_organization_requests()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_platform_operator() and coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
$$;

create policy organization_requests_operator_select on public.organization_requests
  for select to authenticated using ((select public.can_review_organization_requests()));

alter table public.organization_requests add column organization_id uuid references public.organizations(id);

insert into public.permissions (code) values
  ('organization.settings.read'),
  ('organization.settings.manage'),
  ('organization.members.manage'),
  ('organization.roles.manage'),
  ('patients.read'), ('patients.create'), ('patients.update'),
  ('appointments.read'), ('appointments.create'), ('appointments.update'), ('appointments.cancel'),
  ('encounters.read'), ('encounters.create'), ('encounters.update'),
  ('clinical_notes.read'), ('clinical_notes.create'), ('clinical_notes.update'),
  ('clinical_notes.approve'), ('clinical_notes.release'),
  ('prescriptions.create'), ('prescriptions.approve'),
  ('documents.read'), ('documents.upload'), ('documents.delete'),
  ('billing.read'), ('billing.manage'), ('analytics.read'), ('audit.read')
on conflict do nothing;

create function public.review_organization_request(target_request uuid, approved boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  submitted public.organization_requests%rowtype;
  new_organization uuid;
  clinic_admin_role uuid;
  decision text;
begin
  if not public.can_review_organization_requests() then
    raise insufficient_privilege using message = 'Verified platform operator required';
  end if;
  if approved is null then
    return false;
  end if;

  select * into submitted from public.organization_requests where id = target_request for update;
  if not found or submitted.status <> 'pending' then
    return false;
  end if;

  if approved then
    insert into public.organizations (name) values (trim(submitted.organization_name))
      returning id into new_organization;
    insert into public.organization_roles (organization_id, name) values (new_organization, 'CLINIC_ADMIN')
      returning id into clinic_admin_role;
    insert into public.organization_role_permissions (organization_id, role_id, permission_code)
    select new_organization, clinic_admin_role, code
    from public.permissions
    where code in ('organization.settings.read', 'organization.settings.manage', 'organization.members.manage', 'organization.roles.manage', 'analytics.read', 'audit.read');
    insert into public.organization_memberships (organization_id, user_id, role_id)
    values (new_organization, submitted.requester_id, clinic_admin_role);
    decision := 'approved';
  else
    decision := 'declined';
  end if;

  update public.organization_requests set status = decision, organization_id = new_organization where id = target_request;
  insert into public.platform_onboarding_audit (actor_id, request_id, organization_id, decision)
    values (auth.uid(), target_request, new_organization, decision);
  return true;
end;
$$;

revoke execute on function public.is_platform_operator() from public;
revoke execute on function public.can_review_organization_requests() from public;
revoke execute on function public.review_organization_request(uuid, boolean) from public;
grant execute on function public.is_platform_operator() to authenticated;
grant execute on function public.can_review_organization_requests() to authenticated;
grant execute on function public.review_organization_request(uuid, boolean) to authenticated;
