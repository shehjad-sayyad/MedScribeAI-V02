alter table public.organization_roles add column protected boolean not null default false;
update public.organization_roles set protected = true where name in ('CLINIC_ADMIN','DOCTOR','RECEPTIONIST','PATIENT','PLATFORM_SUPER_ADMIN');
alter table public.organization_memberships
  add column branch_id uuid,
  add column department_id uuid,
  add column display_name text not null default '' check (char_length(display_name) <= 100),
  add column specialty text not null default '' check (char_length(specialty) <= 100),
  add column availability text not null default '' check (char_length(availability) <= 300),
  add foreign key (organization_id, branch_id) references public.clinic_branches(organization_id,id);

alter table public.clinic_departments add unique (organization_id,id);
alter table public.organization_memberships add foreign key (organization_id,department_id)
  references public.clinic_departments(organization_id,id);

create table public.clinic_invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email text not null check (email = lower(email) and char_length(email) <= 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
  role_id uuid not null,
  branch_id uuid,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  status text not null default 'pending' check (status in ('pending','accepted','revoked','expired')),
  foreign key (organization_id,role_id) references public.organization_roles(organization_id,id),
  foreign key (organization_id,branch_id) references public.clinic_branches(organization_id,id)
);
create unique index clinic_invitation_pending on public.clinic_invitations(organization_id,email) where status = 'pending';
alter table public.clinic_invitations enable row level security;
revoke all on public.clinic_invitations from anon, authenticated;
grant select on public.clinic_invitations to authenticated;
create policy clinic_invitations_admin on public.clinic_invitations for select to authenticated
  using (public.can_manage_clinic(organization_id) and public.has_organization_permission(organization_id,'organization.members.manage'));

create policy clinic_roles_read on public.organization_roles for select to authenticated using (public.can_manage_clinic(organization_id));
create policy clinic_role_permissions_read on public.organization_role_permissions for select to authenticated using (public.can_manage_clinic(organization_id));
create policy clinic_members_read on public.organization_memberships for select to authenticated
  using (public.can_manage_clinic(organization_id) and public.has_organization_permission(organization_id,'organization.members.manage'));
grant select on public.organization_roles, public.organization_role_permissions to authenticated;

-- The stable admin role is created by platform approval. Existing installations keep the same role ID.
create function public.protect_clinic_role()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.name in ('CLINIC_ADMIN','DOCTOR','RECEPTIONIST','PATIENT','PLATFORM_SUPER_ADMIN') then new.protected := true; end if;
  return new;
end;
$$;
revoke execute on function public.protect_clinic_role() from public, anon, authenticated;
create trigger protect_clinic_role before insert on public.organization_roles for each row execute function public.protect_clinic_role();

insert into public.organization_roles(organization_id,name)
  select o.id, r.name from public.organizations o cross join (values ('DOCTOR'),('RECEPTIONIST'),('PATIENT')) r(name)
  on conflict (organization_id,name) do nothing;

create function public.seed_clinic_staff_roles()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.organization_roles(organization_id,name) values
    (new.organization_id,'DOCTOR'),(new.organization_id,'RECEPTIONIST'),(new.organization_id,'PATIENT')
    on conflict (organization_id,name) do nothing;
  return new;
end;
$$;
revoke execute on function public.seed_clinic_staff_roles() from public, anon, authenticated;
create trigger seed_clinic_staff_roles after insert on public.organization_roles
  for each row when (new.name = 'CLINIC_ADMIN') execute function public.seed_clinic_staff_roles();

create or replace function public.can_manage_clinic(target uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_organization_permission(target, 'organization.settings.manage')
    and exists (select 1 from public.organizations where id = target and clinic_workspace_enabled)
    and exists (select 1 from public.organization_memberships where organization_id = target and user_id = auth.uid() and branch_id is null)
$$;

create function public.can_assign_clinic_role(target uuid, selected_role uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_roles r where r.organization_id = target and r.id = selected_role
      and r.name not in ('CLINIC_ADMIN','PLATFORM_SUPER_ADMIN','PATIENT')
      and not exists (
        select 1 from public.organization_role_permissions p where p.organization_id = target and p.role_id = selected_role
          and (p.permission_code like 'organization.%' or p.permission_code like 'clinical_notes.%'
            or p.permission_code like 'prescriptions.%' or not public.has_organization_permission(target,p.permission_code))
      )
  )
$$;
revoke execute on function public.can_assign_clinic_role(uuid,uuid) from public, anon, authenticated;

create function public.save_clinic_role(target uuid, selected_role uuid, label text, grants text[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare saved uuid;
begin
  perform public.lock_clinic(target);
  if not public.has_organization_permission(target,'organization.roles.manage') then raise insufficient_privilege; end if;
  if upper(trim(label)) in ('CLINIC_ADMIN','DOCTOR','RECEPTIONIST','PATIENT','PLATFORM_SUPER_ADMIN') or exists (
    select 1 from unnest(grants) code where code is null or code like 'organization.%' or code like 'clinical_notes.%'
      or code like 'prescriptions.%' or not public.has_organization_permission(target,code)
  ) then raise insufficient_privilege using message = 'This role or permission cannot be delegated'; end if;
  if selected_role is null then
    insert into public.organization_roles(organization_id,name) values (target,trim(label)) returning id into saved;
  else
    update public.organization_roles set name = trim(label) where organization_id = target and id = selected_role and not protected returning id into saved;
    if not found then raise insufficient_privilege using message = 'Role cannot be edited'; end if;
  end if;
  delete from public.organization_role_permissions where organization_id = target and role_id = saved;
  insert into public.organization_role_permissions(organization_id,role_id,permission_code)
    select distinct target,saved,code from unnest(grants) code;
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id) values (target,auth.uid(),'Role permissions saved',saved);
  return saved;
end;
$$;

create function public.invite_clinic_staff(target uuid, recipient text, selected_role uuid, branch uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare saved uuid;
begin
  perform public.lock_clinic(target);
  if not public.has_organization_permission(target,'organization.members.manage') or not public.can_assign_clinic_role(target,selected_role) then raise insufficient_privilege; end if;
  if branch is not null and not exists (select 1 from public.clinic_branches where organization_id = target and id = branch and active) then raise foreign_key_violation; end if;
  if exists (select 1 from public.organization_memberships m join auth.users u on u.id = m.user_id where m.organization_id = target and lower(u.email) = lower(trim(recipient))) then
    raise unique_violation using message = 'Account already belongs to the organization';
  end if;
  update public.clinic_invitations set status = 'expired' where organization_id = target and email = lower(trim(recipient)) and status = 'pending' and expires_at <= now();
  insert into public.clinic_invitations(organization_id,email,role_id,branch_id) values (target,lower(trim(recipient)),selected_role,branch) returning id into saved;
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id) values (target,auth.uid(),'Staff invited',saved);
  return saved;
end;
$$;

create function public.revoke_clinic_invitation(target uuid, invitation uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.lock_clinic(target);
  if not public.has_organization_permission(target,'organization.members.manage') then raise insufficient_privilege; end if;
  update public.clinic_invitations set status = 'revoked' where organization_id = target and id = invitation and status = 'pending' and expires_at > now();
  if not found then raise no_data_found; end if;
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id) values (target,auth.uid(),'Staff invitation revoked',invitation);
end;
$$;

create function public.my_clinic_invitations()
returns table (id uuid, organization_name text, role_name text, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id,o.name,r.name,i.expires_at from public.clinic_invitations i
  join public.organizations o on o.id=i.organization_id
  join public.organization_roles r on r.id=i.role_id
  join auth.users u on u.id=auth.uid() and u.email_confirmed_at is not null and lower(u.email)=i.email
  where i.status='pending' and i.expires_at>now() and o.status='active' and o.clinic_workspace_enabled
  order by i.expires_at
$$;

create function public.check_clinic_staff_limit(target uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare cap int; state text; trial_end date;
begin
  select p.staff_limit,s.state,s.trial_ends_on into cap,state,trial_end
  from public.organization_subscriptions s join public.platform_plans p on p.id=s.plan_id
  where s.organization_id=target for share of s,p;
  if state='ended' or (state='trial' and trial_end<current_date)
    or (cap is not null and (select count(*) from public.organization_memberships where organization_id=target and status='active')>=cap)
  then raise check_violation using message = 'The organization subscription limits active team members'; end if;
end;
$$;
revoke execute on function public.check_clinic_staff_limit(uuid) from public, anon, authenticated;

create function public.accept_clinic_invitation(invitation uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare target uuid; entry public.clinic_invitations%rowtype;
begin
  select i.organization_id into target from public.clinic_invitations i
    join auth.users u on u.id=auth.uid() and u.email_confirmed_at is not null and lower(u.email)=i.email
    where i.id=invitation;
  if not found then raise insufficient_privilege; end if;
  perform 1 from public.organizations where id=target and status='active' and clinic_workspace_enabled for update;
  if not found then raise insufficient_privilege; end if;
  select * into entry from public.clinic_invitations where id=invitation for update;
  if entry.status<>'pending' or entry.expires_at<=now() then raise insufficient_privilege using message = 'Invitation unavailable'; end if;
  if entry.branch_id is not null and not exists (select 1 from public.clinic_branches where id=entry.branch_id and organization_id=target and active) then raise insufficient_privilege using message = 'Invitation branch is inactive'; end if;
  perform public.check_clinic_staff_limit(target);
  insert into public.organization_memberships(organization_id,user_id,role_id,branch_id) values(target,auth.uid(),entry.role_id,entry.branch_id);
  update public.clinic_invitations set status='accepted' where id=invitation;
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id) values(target,auth.uid(),'Staff invitation accepted',invitation);
end;
$$;

create function public.save_clinic_staff(target uuid, member uuid, selected_role uuid, branch uuid, department uuid, label text, discipline text, hours text, enabled boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare previous text; previous_role text;
begin
  perform public.lock_clinic(target);
  if not public.has_organization_permission(target,'organization.members.manage') or not public.can_assign_clinic_role(target,selected_role) then raise insufficient_privilege; end if;
  select m.status,r.name into previous,previous_role from public.organization_memberships m join public.organization_roles r on r.id=m.role_id where m.organization_id=target and m.user_id=member;
  if not found or previous_role in ('CLINIC_ADMIN','PLATFORM_SUPER_ADMIN','PATIENT') then raise insufficient_privilege; end if;
  if branch is not null and not exists (select 1 from public.clinic_branches where organization_id=target and id=branch and active) then raise foreign_key_violation; end if;
  if department is not null and not exists (select 1 from public.clinic_departments where organization_id=target and id=department and active and (branch_id is null or branch_id=branch)) then raise foreign_key_violation; end if;
  if enabled and previous<>'active' then perform public.check_clinic_staff_limit(target); end if;
  update public.organization_memberships set role_id=selected_role, branch_id=branch, department_id=department, display_name=trim(label), specialty=trim(discipline), availability=trim(hours),
    status=case when enabled then 'active' else 'suspended' end where organization_id=target and user_id=member;
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id) values(target,auth.uid(),'Staff membership updated',member);
end;
$$;

revoke execute on function public.save_clinic_role(uuid,uuid,text,text[]),
  public.invite_clinic_staff(uuid,text,uuid,uuid), public.revoke_clinic_invitation(uuid,uuid), public.my_clinic_invitations(),
  public.accept_clinic_invitation(uuid), public.save_clinic_staff(uuid,uuid,uuid,uuid,uuid,text,text,text,boolean) from public, anon;
grant execute on function public.save_clinic_role(uuid,uuid,text,text[]),
  public.invite_clinic_staff(uuid,text,uuid,uuid), public.revoke_clinic_invitation(uuid,uuid), public.my_clinic_invitations(),
  public.accept_clinic_invitation(uuid), public.save_clinic_staff(uuid,uuid,uuid,uuid,uuid,text,text,text,boolean) to authenticated;

create function public.clinic_staff_directory(target uuid)
returns table(user_id uuid, role_id uuid, status text, branch_id uuid, department_id uuid, display_name text, specialty text, availability text, email text)
language sql stable security definer set search_path = '' as $$
  select m.user_id,m.role_id,m.status,m.branch_id,m.department_id,m.display_name,m.specialty,m.availability,u.email::text
  from public.organization_memberships m join auth.users u on u.id=m.user_id
  where m.organization_id=target and public.can_manage_clinic(target)
    and public.has_organization_permission(target,'organization.members.manage')
  order by u.email,m.user_id
$$;

create function public.clinic_delegable_permissions(target uuid)
returns table(code text)
language sql stable security definer set search_path = '' as $$
  select p.code from public.permissions p where public.can_manage_clinic(target)
    and public.has_organization_permission(target,'organization.roles.manage')
    and public.has_organization_permission(target,p.code)
    and p.code not like 'organization.%' and p.code not like 'clinical_notes.%' and p.code not like 'prescriptions.%'
  order by p.code
$$;
revoke execute on function public.clinic_staff_directory(uuid), public.clinic_delegable_permissions(uuid) from public, anon;
grant execute on function public.clinic_staff_directory(uuid), public.clinic_delegable_permissions(uuid) to authenticated;
