alter table public.organizations
  add column clinic_email text check (char_length(clinic_email) <= 254),
  add column clinic_phone text check (char_length(clinic_phone) <= 50),
  add column clinic_brand text check (char_length(clinic_brand) <= 100),
  add column clinic_timezone text not null default 'UTC',
  add column clinic_workspace_enabled boolean not null default true;

create table public.clinic_branches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 100),
  address text not null default '' check (char_length(address) <= 300),
  contact text not null default '' check (char_length(contact) <= 100),
  working_hours text not null default '' check (char_length(working_hours) <= 300),
  active boolean not null default true,
  unique (organization_id, id),
  unique (organization_id, name)
);

create table public.clinic_departments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  branch_id uuid,
  name text not null check (char_length(trim(name)) between 2 and 100),
  active boolean not null default true,
  foreign key (organization_id, branch_id) references public.clinic_branches(organization_id, id),
  unique nulls not distinct (organization_id, branch_id, name)
);

create table public.clinic_admin_audit (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  event text not null,
  resource_id uuid not null,
  created_at timestamptz not null default now()
);
create index clinic_admin_audit_recent on public.clinic_admin_audit (organization_id, created_at desc);

create function public.can_manage_clinic(target uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_organization_permission(target, 'organization.settings.manage')
    and exists (select 1 from public.organizations where id = target and clinic_workspace_enabled)
$$;
revoke execute on function public.can_manage_clinic(uuid) from public, anon;
grant execute on function public.can_manage_clinic(uuid) to authenticated;

alter table public.clinic_branches enable row level security;
alter table public.clinic_departments enable row level security;
alter table public.clinic_admin_audit enable row level security;
revoke all on public.clinic_branches, public.clinic_departments, public.clinic_admin_audit from anon, authenticated;
grant select on public.clinic_branches, public.clinic_departments, public.clinic_admin_audit to authenticated;
create policy clinic_branches_read on public.clinic_branches for select to authenticated using (public.can_manage_clinic(organization_id));
create policy clinic_departments_read on public.clinic_departments for select to authenticated using (public.can_manage_clinic(organization_id));
create policy clinic_audit_read on public.clinic_admin_audit for select to authenticated using (public.can_manage_clinic(organization_id));

-- Lock the tenant before writes so suspension, feature changes and capacity checks serialize.
create function public.lock_clinic(target uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.organizations where id = target for update;
  if not public.can_manage_clinic(target) then
    raise insufficient_privilege using message = 'Clinic administration access required';
  end if;
end;
$$;
revoke execute on function public.lock_clinic(uuid) from public, anon, authenticated;

create function public.save_clinic_profile(target uuid, label text, email text, phone text, brand text, timezone_name text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.lock_clinic(target);
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = timezone_name) then
    raise invalid_parameter_value using message = 'Invalid clinic timezone';
  end if;
  update public.organizations set name = trim(label), clinic_email = nullif(trim(email), ''),
    clinic_phone = nullif(trim(phone), ''), clinic_brand = nullif(trim(brand), ''), clinic_timezone = timezone_name
    where id = target;
  insert into public.clinic_admin_audit (organization_id, actor_id, event, resource_id)
    values (target, auth.uid(), 'Organization profile updated', target);
end;
$$;

create function public.save_clinic_branch(target uuid, branch uuid, label text, street text, details text, hours text, enabled boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  saved uuid;
  branch_cap integer;
  subscription_state text;
  trial_end date;
  previously_active boolean;
begin
  perform public.lock_clinic(target);
  if branch is not null then
    select active into previously_active from public.clinic_branches where organization_id = target and id = branch;
    if not found then raise no_data_found using message = 'Branch unavailable'; end if;
  end if;
  if enabled and not coalesce(previously_active, false) then
    select p.branch_limit, s.state, s.trial_ends_on into branch_cap, subscription_state, trial_end
    from public.organization_subscriptions s join public.platform_plans p on p.id = s.plan_id
    where s.organization_id = target for share of s, p;
    if subscription_state = 'ended' or (subscription_state = 'trial' and trial_end < current_date)
        or (branch_cap is not null and (select count(*) from public.clinic_branches where organization_id = target and active) >= branch_cap) then
      raise check_violation using message = 'The organization subscription does not allow another active branch';
    end if;
  end if;
  if branch is null then
    insert into public.clinic_branches (organization_id, name, address, contact, working_hours, active)
      values (target, trim(label), trim(street), trim(details), trim(hours), enabled) returning id into saved;
  else
    update public.clinic_branches set name = trim(label), address = trim(street), contact = trim(details),
      working_hours = trim(hours), active = enabled where organization_id = target and id = branch returning id into saved;
  end if;
  insert into public.clinic_admin_audit (organization_id, actor_id, event, resource_id)
    values (target, auth.uid(), case when branch is null then 'Branch created' else 'Branch updated' end, saved);
  return saved;
end;
$$;

create function public.save_clinic_department(target uuid, department uuid, branch uuid, label text, enabled boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare saved uuid;
begin
  perform public.lock_clinic(target);
  if department is null then
    insert into public.clinic_departments (organization_id, branch_id, name, active)
      values (target, branch, trim(label), enabled) returning id into saved;
  else
    update public.clinic_departments set branch_id = branch, name = trim(label), active = enabled
      where organization_id = target and id = department returning id into saved;
    if not found then raise no_data_found using message = 'Department unavailable'; end if;
  end if;
  insert into public.clinic_admin_audit (organization_id, actor_id, event, resource_id)
    values (target, auth.uid(), case when department is null then 'Department created' else 'Department updated' end, saved);
  return saved;
end;
$$;

create function public.set_clinic_workspace_enabled(target uuid, enabled boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_review_organization_requests() then
    raise insufficient_privilege using message = 'Verified platform operator required';
  end if;
  update public.organizations set clinic_workspace_enabled = enabled where id = target;
  if not found then raise no_data_found using message = 'Organization unavailable'; end if;
  insert into public.clinic_admin_audit (organization_id, actor_id, event, resource_id)
    values (target, auth.uid(), case when enabled then 'Clinic workspace enabled' else 'Clinic workspace disabled' end, target);
end;
$$;

revoke execute on function public.save_clinic_profile(uuid,text,text,text,text,text),
  public.save_clinic_branch(uuid,uuid,text,text,text,text,boolean),
  public.save_clinic_department(uuid,uuid,uuid,text,boolean),
  public.set_clinic_workspace_enabled(uuid,boolean) from public, anon;
grant execute on function public.save_clinic_profile(uuid,text,text,text,text,text),
  public.save_clinic_branch(uuid,uuid,text,text,text,text,boolean),
  public.save_clinic_department(uuid,uuid,uuid,text,boolean),
  public.set_clinic_workspace_enabled(uuid,boolean) to authenticated;
