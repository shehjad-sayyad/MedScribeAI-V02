alter table public.care_patients add column linked_user_id uuid references public.profiles(id);
update public.care_patients p set linked_user_id=u.id from auth.users u
  where lower(u.email)=p.email and u.email_confirmed_at is not null;
create unique index care_patient_account_per_org on public.care_patients(organization_id,linked_user_id)
  where linked_user_id is not null;

create function public.care_link_initial_patient()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  select u.id into new.linked_user_id from auth.users u
    where lower(u.email)=new.email and u.email_confirmed_at is not null;
  return new;
end;
$$;
create trigger care_link_patient_on_registration before insert on public.care_patients
  for each row execute function public.care_link_initial_patient();
create function public.care_link_on_confirmation()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.email_confirmed_at is not null and old.email_confirmed_at is null then
    update public.care_patients p set linked_user_id=new.id where p.email=lower(new.email)
      and p.linked_user_id is null and not exists (select 1 from public.care_patients q
        where q.organization_id=p.organization_id and q.linked_user_id=new.id);
  end if;
  return new;
end;
$$;
create trigger care_link_verified_account after update of email_confirmed_at on auth.users
  for each row execute function public.care_link_on_confirmation();
revoke execute on function public.care_link_initial_patient(), public.care_link_on_confirmation() from public,anon,authenticated;

create or replace function public.care_owns_patient(patient uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from public.care_patients p join public.organizations o on o.id=p.organization_id
    where p.id=patient and p.linked_user_id=auth.uid() and o.status='active' and o.clinic_workspace_enabled
  )
$$;

create table public.care_identity_transfers (
  patient_id uuid primary key references public.care_patients(id),
  requested_by uuid not null references public.profiles(id),
  recipient uuid not null references public.profiles(id),
  expires_at timestamptz not null,
  check (requested_by<>recipient)
);
alter table public.care_identity_transfers enable row level security;
revoke all on public.care_identity_transfers from public,anon,authenticated;

create function public.care_request_identity_transfer(patient uuid, destination text)
returns void language plpgsql security definer set search_path='' as $$
declare account uuid; target uuid;
begin
  if not public.care_owns_patient(patient) then raise insufficient_privilege; end if;
  perform 1 from public.care_patients where id=patient for update;
  if not public.care_owns_patient(patient) then raise insufficient_privilege; end if;
  select u.id into account from auth.users u where lower(u.email)=lower(trim(destination)) and u.email_confirmed_at is not null;
  if not found or account=auth.uid() then raise check_violation using message='A different verified account is required'; end if;
  insert into public.care_identity_transfers values(patient,auth.uid(),account,now()+interval '30 minutes')
    on conflict (patient_id) do update set requested_by=excluded.requested_by,recipient=excluded.recipient,expires_at=excluded.expires_at;
  select organization_id into target from public.care_patients where id=patient;
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id)
    values(target,auth.uid(),'Patient identity transfer requested',patient);
end;
$$;

create function public.care_identity_transfer_inbox()
returns table(patient_id uuid, clinic text, expires_at timestamptz)
language sql stable security definer set search_path='' as $$
  select t.patient_id,o.name,t.expires_at from public.care_identity_transfers t
    join public.care_patients p on p.id=t.patient_id and p.linked_user_id=t.requested_by
    join public.organizations o on o.id=p.organization_id and o.status='active' and o.clinic_workspace_enabled
    where t.recipient=auth.uid() and t.expires_at>now()
$$;

create function public.care_finish_identity_transfer(patient uuid, accept boolean)
returns void language plpgsql security definer set search_path='' as $$
declare current_patient public.care_patients%rowtype; pending public.care_identity_transfers%rowtype; address text;
begin
  select * into current_patient from public.care_patients where id=patient for update;
  if accept is false and public.care_owns_patient(patient) then
    delete from public.care_identity_transfers where patient_id=patient;
    return;
  end if;
  select * into pending from public.care_identity_transfers where patient_id=patient and recipient=auth.uid() and expires_at>now();
  if not found or accept is distinct from true or current_patient.linked_user_id is distinct from pending.requested_by
    or not exists(select 1 from public.organizations where id=current_patient.organization_id and status='active' and clinic_workspace_enabled)
  then raise insufficient_privilege; end if;
  select lower(email) into address from auth.users where id=auth.uid() and email_confirmed_at is not null;
  if not found then raise insufficient_privilege; end if;
  update public.care_patients set linked_user_id=auth.uid(),email=address where id=patient;
  delete from public.care_identity_transfers where patient_id=patient;
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id)
    values(current_patient.organization_id,auth.uid(),'Patient identity transfer accepted',patient);
end;
$$;

create table public.clinical_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  name text not null check(char_length(trim(name)) between 2 and 100),
  guidance text not null check(char_length(trim(guidance)) between 2 and 3000),
  active boolean not null default true,
  unique(organization_id,name)
);
alter table public.clinical_templates enable row level security;
revoke all on public.clinical_templates from public,anon,authenticated;
grant select on public.clinical_templates to authenticated;
create policy templates_for_clinic_team on public.clinical_templates for select to authenticated using (
  public.can_manage_clinic(organization_id) or (active and exists(
    select 1 from public.care_locations() l where l.organization_id=clinical_templates.organization_id and l.role='DOCTOR'
  ))
);

create function public.save_clinical_template(target uuid, template uuid, title text, body text, enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
declare saved uuid;
begin
  perform public.lock_clinic(target);
  if template is null then
    insert into public.clinical_templates(organization_id,name,guidance,active) values(target,trim(title),trim(body),enabled) returning id into saved;
  else
    update public.clinical_templates set name=trim(title),guidance=trim(body),active=enabled
      where organization_id=target and id=template returning id into saved;
    if not found then raise insufficient_privilege; end if;
  end if;
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id)
    values(target,auth.uid(),'Clinical template updated',saved);
end;
$$;

revoke execute on function public.care_request_identity_transfer(uuid,text),public.care_identity_transfer_inbox(),
 public.care_finish_identity_transfer(uuid,boolean),public.save_clinical_template(uuid,uuid,text,text,boolean) from public,anon;
grant execute on function public.care_request_identity_transfer(uuid,text),public.care_identity_transfer_inbox(),
 public.care_finish_identity_transfer(uuid,boolean),public.save_clinical_template(uuid,uuid,text,text,boolean) to authenticated;
