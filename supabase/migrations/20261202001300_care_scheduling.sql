create table public.care_patients (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  branch_id uuid not null,
  patient_number bigint generated always as identity,
  name text not null check (char_length(trim(name)) between 2 and 120),
  email text not null check (email = lower(trim(email)) and char_length(email) <= 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
  phone text not null default '' check (char_length(phone) <= 60),
  emergency_contact text not null default '' check (char_length(emergency_contact) <= 120),
  created_at timestamptz not null default now(),
  unique (organization_id,id), unique (organization_id,email),
  foreign key (organization_id,branch_id) references public.clinic_branches(organization_id,id)
);
create table public.care_slots (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  branch_id uuid not null,
  doctor_id uuid not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  unique (organization_id,id),
  foreign key (organization_id,branch_id) references public.clinic_branches(organization_id,id),
  foreign key (organization_id,doctor_id) references public.organization_memberships(organization_id,user_id),
  check (starts_at < ends_at and ends_at <= starts_at + interval '4 hours')
);
create index care_slots_doctor_time on public.care_slots(doctor_id,starts_at,ends_at);
create index care_slots_org_time on public.care_slots(organization_id,starts_at);

create table public.care_appointments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  patient_id uuid not null,
  slot_id uuid not null,
  status text not null default 'booked' check (status in ('booked','waiting','called','in_consultation','completed','cancelled','no_show')),
  queue_token bigint generated always as identity,
  checked_in_at timestamptz,
  created_at timestamptz not null default now(),
  unique (organization_id,id),
  foreign key (organization_id,patient_id) references public.care_patients(organization_id,id),
  foreign key (organization_id,slot_id) references public.care_slots(organization_id,id)
);
create unique index care_appointment_claimed_slot on public.care_appointments(slot_id) where status not in ('cancelled','no_show');
create index care_appointment_patient_history on public.care_appointments(patient_id,created_at desc);

create function public.care_has_role(target uuid, branch uuid, requested text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_memberships m
    join public.organizations o on o.id = m.organization_id
    join public.organization_roles r on r.organization_id=m.organization_id and r.id=m.role_id
    join public.clinic_branches b on b.id=branch and b.organization_id=m.organization_id
    where m.organization_id=target and m.user_id=auth.uid() and m.status='active'
      and o.status='active' and o.clinic_workspace_enabled and b.active
      and r.protected and r.name=requested and (m.branch_id is null or m.branch_id=branch)
  )
$$;

create function public.care_owns_patient(patient uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.care_patients p join public.organizations o on o.id=p.organization_id
    join auth.users u on u.id=auth.uid() and u.email_confirmed_at is not null and lower(u.email)=p.email
    where p.id=patient and o.status='active' and o.clinic_workspace_enabled
  )
$$;

create function public.care_can_read_visit(visit uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.care_appointments a join public.care_slots s on s.id=a.slot_id
    where a.id=visit and (
      public.care_owns_patient(a.patient_id) or public.care_has_role(a.organization_id,s.branch_id,'RECEPTIONIST')
      or (s.doctor_id=auth.uid() and public.care_has_role(a.organization_id,s.branch_id,'DOCTOR'))
    )
  )
$$;

create function public.care_is_visit_doctor(visit uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.care_appointments a join public.care_slots s on s.id=a.slot_id
    where a.id=visit and s.doctor_id=auth.uid() and public.care_has_role(a.organization_id,s.branch_id,'DOCTOR'))
$$;

alter table public.care_patients enable row level security;
alter table public.care_slots enable row level security;
alter table public.care_appointments enable row level security;
revoke all on public.care_patients,public.care_slots,public.care_appointments from anon,authenticated;
grant select on public.care_patients,public.care_slots,public.care_appointments to authenticated;
create policy care_read_patient on public.care_patients for select to authenticated using (
  public.care_owns_patient(id) or public.care_has_role(organization_id,branch_id,'RECEPTIONIST')
  or exists (select 1 from public.care_appointments a where a.patient_id=care_patients.id and public.care_is_visit_doctor(a.id))
);
create policy care_read_appointment on public.care_appointments for select to authenticated using (public.care_can_read_visit(id));
create policy care_read_slot on public.care_slots for select to authenticated using (
  public.care_has_role(organization_id,branch_id,'RECEPTIONIST')
  or public.care_has_role(organization_id,branch_id,'CLINIC_ADMIN')
  or (doctor_id=auth.uid() and public.care_has_role(organization_id,branch_id,'DOCTOR'))
  or exists (select 1 from public.care_patients p where p.organization_id=care_slots.organization_id and public.care_owns_patient(p.id))
);

create function public.care_locations()
returns table(organization_id uuid, clinic text, timezone text, branch_id uuid, branch text, role text)
language sql stable security definer set search_path = '' as $$
  select o.id,o.name,o.clinic_timezone,b.id,b.name,r.name from public.organization_memberships m
  join public.organizations o on o.id=m.organization_id
  join public.organization_roles r on r.organization_id=o.id and r.id=m.role_id
  join public.clinic_branches b on b.organization_id=o.id and (m.branch_id is null or b.id=m.branch_id)
  where m.user_id=auth.uid() and r.name in ('CLINIC_ADMIN','RECEPTIONIST','DOCTOR')
    and public.care_has_role(o.id,b.id,r.name)
  order by o.name,b.name
$$;
create function public.care_doctors(target uuid, branch uuid)
returns table(id uuid, name text)
language sql stable security definer set search_path = '' as $$
  select m.user_id,coalesce(nullif(m.display_name,''),'Doctor '||left(m.user_id::text,8))
  from public.organization_memberships m join public.organization_roles r on r.id=m.role_id
  where m.organization_id=target and m.status='active' and r.protected and r.name='DOCTOR'
    and (m.branch_id is null or m.branch_id=branch)
    and (public.care_has_role(target,branch,'RECEPTIONIST') or public.care_has_role(target,branch,'CLINIC_ADMIN')
      or exists (select 1 from public.care_patients p where p.organization_id=target and public.care_owns_patient(p.id)))
  order by 2
$$;

create function public.care_register_patient(target uuid, branch uuid, patient uuid, label text, address text, contact text, emergency text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare saved uuid;
begin
  if not public.care_has_role(target,branch,'RECEPTIONIST') then raise insufficient_privilege; end if;
  if patient is null then
    insert into public.care_patients(organization_id,branch_id,name,email,phone,emergency_contact)
      values(target,branch,trim(label),lower(trim(address)),trim(contact),trim(emergency)) returning id into saved;
  else
    -- Patient ownership is fixed at registration. Changing a login binding needs an independent identity workflow.
    update public.care_patients set name=trim(label),phone=trim(contact),emergency_contact=trim(emergency)
      where organization_id=target and branch_id=branch and id=patient and email=lower(trim(address)) returning id into saved;
    if not found then raise insufficient_privilege; end if;
  end if;
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id) values(target,auth.uid(),case when patient is null then 'Patient registered' else 'Patient profile updated' end,saved);
  return saved;
end;
$$;

create function public.care_create_slot(target uuid, branch uuid, doctor uuid, start_time timestamptz, end_time timestamptz)
returns uuid language plpgsql security definer set search_path = '' as $$
declare saved uuid;
begin
  if not (public.care_has_role(target,branch,'CLINIC_ADMIN') or public.care_has_role(target,branch,'RECEPTIONIST')
    or (auth.uid()=doctor and public.care_has_role(target,branch,'DOCTOR'))) then raise insufficient_privilege; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(doctor::text,0));
  if not exists (select 1 from public.organization_memberships m join public.organization_roles r on r.id=m.role_id
    where m.organization_id=target and m.user_id=doctor and m.status='active' and r.protected and r.name='DOCTOR'
      and (m.branch_id is null or m.branch_id=branch)) then raise insufficient_privilege; end if;
  if start_time < now() - interval '12 hours' or exists (
    select 1 from public.care_slots s where s.doctor_id=doctor and s.starts_at<end_time and s.ends_at>start_time
  ) then raise check_violation using message='Availability overlaps or is in the past'; end if;
  insert into public.care_slots(organization_id,branch_id,doctor_id,starts_at,ends_at) values(target,branch,doctor,start_time,end_time) returning id into saved;
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id) values(target,auth.uid(),'Availability added',saved);
  return saved;
end;
$$;

create function public.care_book_visit(patient uuid, slot uuid, replace_visit uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare timing public.care_slots%rowtype; subject public.care_patients%rowtype; old public.care_appointments%rowtype; saved uuid; staff boolean;
begin
  select * into timing from public.care_slots where id=slot;
  select * into subject from public.care_patients where id=patient;
  if timing.id is null or subject.id is null or timing.organization_id<>subject.organization_id or timing.branch_id<>subject.branch_id then raise insufficient_privilege; end if;
  staff := public.care_has_role(timing.organization_id,timing.branch_id,'RECEPTIONIST');
  if not staff and not public.care_owns_patient(patient) then raise insufficient_privilege; end if;
  if not exists (select 1 from public.clinic_branches b where b.id=timing.branch_id and b.active)
    or not exists (select 1 from public.organization_memberships m join public.organization_roles r on r.id=m.role_id
      where m.organization_id=timing.organization_id and m.user_id=timing.doctor_id and m.status='active'
        and r.name='DOCTOR' and r.protected and (m.branch_id is null or m.branch_id=timing.branch_id))
    or timing.ends_at<=now() or (not staff and timing.starts_at<now()) then raise check_violation using message='Slot is unavailable'; end if;
  if replace_visit is not null then
    select * into old from public.care_appointments where id=replace_visit and patient_id=patient for update;
    if not found or old.status<>'booked' then raise check_violation using message='Appointment cannot be rescheduled'; end if;
    update public.care_appointments set status='cancelled' where id=old.id;
  end if;
  insert into public.care_appointments(organization_id,patient_id,slot_id) values(timing.organization_id,patient,slot) returning id into saved;
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id) values(timing.organization_id,auth.uid(),case when replace_visit is null then 'Appointment booked' else 'Appointment rescheduled' end,saved);
  return saved;
end;
$$;

create function public.care_change_visit(visit uuid, next_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare current_visit public.care_appointments%rowtype; timing public.care_slots%rowtype; staff boolean; doctor boolean;
begin
  select * into current_visit from public.care_appointments where id=visit for update;
  if not found then raise insufficient_privilege; end if;
  select * into timing from public.care_slots where id=current_visit.slot_id;
  staff := public.care_has_role(current_visit.organization_id,timing.branch_id,'RECEPTIONIST');
  doctor := public.care_is_visit_doctor(visit);
  if not coalesce(
    (current_visit.status='booked' and next_status in ('waiting','no_show') and staff)
    or (current_visit.status='booked' and next_status='cancelled' and (staff or (timing.starts_at>now() and public.care_owns_patient(current_visit.patient_id))))
    or (current_visit.status='waiting' and next_status='called' and (staff or doctor))
    or (current_visit.status in ('waiting','called') and next_status='in_consultation' and doctor)
    or (current_visit.status='in_consultation' and next_status='completed' and doctor),false)
  then raise insufficient_privilege using message='Appointment transition denied'; end if;
  update public.care_appointments set status=next_status,checked_in_at=case when next_status='waiting' then now() else checked_in_at end where id=visit;
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id) values(current_visit.organization_id,auth.uid(),'Appointment '||next_status,visit);
end;
$$;

revoke execute on function public.care_has_role(uuid,uuid,text),public.care_owns_patient(uuid),public.care_can_read_visit(uuid),public.care_is_visit_doctor(uuid),
  public.care_locations(),public.care_doctors(uuid,uuid),public.care_register_patient(uuid,uuid,uuid,text,text,text,text),
  public.care_create_slot(uuid,uuid,uuid,timestamptz,timestamptz),public.care_book_visit(uuid,uuid,uuid),public.care_change_visit(uuid,text) from public,anon;
grant execute on function public.care_has_role(uuid,uuid,text),public.care_owns_patient(uuid),public.care_can_read_visit(uuid),public.care_is_visit_doctor(uuid),
  public.care_locations(),public.care_doctors(uuid,uuid),public.care_register_patient(uuid,uuid,uuid,text,text,text,text),
  public.care_create_slot(uuid,uuid,uuid,timestamptz,timestamptz),public.care_book_visit(uuid,uuid,uuid),public.care_change_visit(uuid,text) to authenticated;

create function public.care_portal_locations()
returns table(organization_id uuid,clinic text,timezone text,branch_id uuid,branch text,patient_id uuid)
language sql stable security definer set search_path = '' as $$
  select o.id,o.name,o.clinic_timezone,b.id,b.name,p.id
  from public.care_patients p join public.organizations o on o.id=p.organization_id
  join public.clinic_branches b on b.id=p.branch_id and b.organization_id=o.id
  where b.active and public.care_owns_patient(p.id) order by o.name,b.name
$$;

create function public.care_open_slots(target uuid, branch uuid)
returns table(id uuid, doctor_id uuid, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.id,s.doctor_id,s.starts_at,s.ends_at from public.care_slots s
  join public.clinic_branches b on b.id=s.branch_id and b.active
  join public.organization_memberships m on m.organization_id=s.organization_id and m.user_id=s.doctor_id and m.status='active'
  join public.organization_roles r on r.id=m.role_id and r.protected and r.name='DOCTOR'
  where s.organization_id=target and s.branch_id=branch and (m.branch_id is null or m.branch_id=branch)
    and s.ends_at > now() and s.starts_at < now()+interval '30 days' and
    (public.care_has_role(target,branch,'RECEPTIONIST') or (
      s.starts_at>now() and exists(select 1 from public.care_patients p where p.organization_id=target and p.branch_id=branch and public.care_owns_patient(p.id))
    )) and not exists(select 1 from public.care_appointments a where a.slot_id=s.id and a.status not in ('cancelled','no_show'))
  order by s.starts_at,s.id limit 100
$$;
revoke execute on function public.care_portal_locations(),public.care_open_slots(uuid,uuid) from public,anon;
grant execute on function public.care_portal_locations(),public.care_open_slots(uuid,uuid) to authenticated;

create view public.care_visit_list with (security_invoker=true) as
  select a.id,a.organization_id,a.patient_id,a.status,a.queue_token,a.checked_in_at,a.created_at,
    s.branch_id,s.doctor_id,s.starts_at,s.ends_at,p.name as patient_name,p.patient_number
  from public.care_appointments a join public.care_slots s on s.id=a.slot_id and s.organization_id=a.organization_id
  join public.care_patients p on p.id=a.patient_id and p.organization_id=a.organization_id;
revoke all on public.care_visit_list from anon,authenticated;
grant select on public.care_visit_list to authenticated;
