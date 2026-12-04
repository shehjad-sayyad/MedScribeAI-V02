create table public.clinic_closures (
  organization_id uuid not null,
  branch_id uuid not null,
  closure_day date not null,
  reason text not null check(char_length(trim(reason)) between 2 and 160),
  primary key(organization_id,branch_id,closure_day),
  foreign key(organization_id,branch_id) references public.clinic_branches(organization_id,id)
);
alter table public.clinic_closures enable row level security;
revoke all on public.clinic_closures from public,anon,authenticated;
grant select on public.clinic_closures to authenticated;
create policy clinic_closure_read on public.clinic_closures for select to authenticated using (public.can_manage_clinic(organization_id));

create function public.save_clinic_closure(target uuid, site uuid, day date, label text)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform public.lock_clinic(target);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(site::text,24));
  if label is null then
    delete from public.clinic_closures where organization_id=target and branch_id=site and closure_day=day;
  else
    insert into public.clinic_closures values(target,site,day,trim(label))
    on conflict (organization_id,branch_id,closure_day) do update set reason=excluded.reason;
  end if;
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id)
    values(target,auth.uid(),case when label is null then 'Branch closure removed' else 'Branch closure saved' end,site);
end;
$$;

create function public.care_is_closed(site uuid, starts timestamptz, ends timestamptz)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.clinic_closures c join public.organizations o on o.id=c.organization_id
   where c.branch_id=site and c.closure_day between (starts at time zone o.clinic_timezone)::date
   and ((ends - interval '1 microsecond') at time zone o.clinic_timezone)::date)
$$;

create function public.care_enforce_closure()
returns trigger language plpgsql security definer set search_path='' as $$
declare site uuid; starts timestamptz; ends timestamptz;
begin
  if tg_table_name='care_slots' then
    site:=new.branch_id; starts:=new.starts_at; ends:=new.ends_at;
  else
    select branch_id,starts_at,ends_at into site,starts,ends from public.care_slots where id=new.slot_id;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(site::text,24));
  if public.care_is_closed(site,starts,ends) then
    raise check_violation using message='The branch is closed for this appointment';
  end if;
  return new;
end;
$$;

create trigger care_slot_closure before insert on public.care_slots for each row execute function public.care_enforce_closure();
create trigger care_booking_closure before insert on public.care_appointments for each row execute function public.care_enforce_closure();

revoke execute on function public.care_is_closed(uuid,timestamptz,timestamptz),public.care_enforce_closure() from public,anon,authenticated;
revoke execute on function public.save_clinic_closure(uuid,uuid,date,text) from public,anon;
grant execute on function public.save_clinic_closure(uuid,uuid,date,text) to authenticated;

alter table public.inquiries add column closed_at timestamptz;
alter table public.inquiries add column closed_by uuid references public.profiles(id) on delete set null;
grant select on public.inquiries to authenticated;
create policy platform_inquiries_mfa on public.inquiries for select to authenticated
  using ((select public.can_review_organization_requests()));

create function public.platform_close_inquiry(inquiry uuid, close_item boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not public.can_review_organization_requests() or close_item is null then raise insufficient_privilege; end if;
  update public.inquiries set closed_at=case when close_item then now() end,
    closed_by=case when close_item then auth.uid() end where id=inquiry;
  if not found then raise no_data_found; end if;
end;
$$;
revoke execute on function public.platform_close_inquiry(uuid,boolean) from public,anon;
grant execute on function public.platform_close_inquiry(uuid,boolean) to authenticated;

create or replace function public.care_open_slots(target uuid, branch uuid)
returns table(id uuid, doctor_id uuid, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.id,s.doctor_id,s.starts_at,s.ends_at from public.care_slots s
  join public.clinic_branches b on b.id=s.branch_id and b.active
  join public.organization_memberships m on m.organization_id=s.organization_id and m.user_id=s.doctor_id and m.status='active'
  join public.organization_roles r on r.id=m.role_id and r.protected and r.name='DOCTOR'
  where s.organization_id=target and s.branch_id=branch and (m.branch_id is null or m.branch_id=branch)
    and not public.care_is_closed(s.branch_id,s.starts_at,s.ends_at)
    and s.ends_at > now() and s.starts_at < now()+interval '30 days' and
    (public.care_has_role(target,branch,'RECEPTIONIST') or (
      s.starts_at>now() and exists(select 1 from public.care_patients p where p.organization_id=target and p.branch_id=branch and public.care_owns_patient(p.id))
    )) and not exists(select 1 from public.care_appointments a where a.slot_id=s.id and a.status not in ('cancelled','no_show'))
  order by s.starts_at,s.id limit 100
$$;
