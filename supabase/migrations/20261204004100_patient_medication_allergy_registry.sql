create table public.care_patient_registry (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null references public.care_appointments(id),
  patient_id uuid not null,
  organization_id uuid not null,
  branch_id uuid not null,
  kind text not null,
  substance text not null check(char_length(trim(substance)) between 1 and 200),
  state text not null,
  details text not null check(char_length(details)<=1000),
  severity text check(severity in ('mild','moderate','severe','unknown')),
  source text not null check(source in ('patient_report','existing_record','clinician')),
  recorded_by uuid not null references public.profiles(id),
  recorded_at timestamptz not null default now(),
  replaces uuid unique references public.care_patient_registry(id),
  foreign key(organization_id,patient_id) references public.care_patients(organization_id,id),
  foreign key(organization_id,branch_id) references public.clinic_branches(organization_id,id),
  check ((kind='medication' and state in ('current','previous','uncertain') and severity is null)
      or (kind='allergy' and state in ('reported','confirmed','ruled_out','uncertain')))
);
create index care_patient_registry_scope on public.care_patient_registry(organization_id,branch_id,patient_id,recorded_at desc,id);
alter table public.care_patient_registry enable row level security;
revoke all on public.care_patient_registry from public,anon,authenticated;

create function public.care_patient_registry_for_visit(visit uuid)
returns table(id uuid,kind text,substance text,state text,details text,severity text,
  source text,recorded_at timestamptz,replaces uuid,superseded boolean)
language sql stable security definer set search_path='' as $$
  select r.id,r.kind,r.substance,r.state,r.details,r.severity,r.source,r.recorded_at,r.replaces,
    exists(select 1 from public.care_patient_registry h where h.replaces=r.id)
  from public.care_appointments a
  join public.care_slots s on s.organization_id=a.organization_id and s.id=a.slot_id
  join public.care_patient_registry r on r.patient_id=a.patient_id and r.organization_id=a.organization_id and r.branch_id=s.branch_id
  where a.id=visit and a.status in ('in_consultation','completed') and public.care_is_visit_doctor(a.id)
  order by r.recorded_at desc,r.id limit 60
$$;

create function public.care_save_patient_registry(visit uuid, item_kind text, item_substance text,
  item_state text, item_details text, item_severity text, item_source text, previous uuid)
returns void language plpgsql security definer set search_path='' as $$
declare encounter public.care_appointments%rowtype; site uuid; item uuid;
begin
  if not public.care_is_visit_doctor(visit) then raise insufficient_privilege; end if;
  select * into encounter from public.care_appointments where id=visit for update;
  if encounter.status <> 'in_consultation' or exists (
    select 1 from public.care_records r where r.visit_id=visit and r.status in ('in_review','approved','released')
  ) then raise check_violation; end if;
  select branch_id into site from public.care_slots where organization_id=encounter.organization_id and id=encounter.slot_id;
  if previous is not null then
    perform 1 from public.care_patient_registry p
      where p.id=previous and p.patient_id=encounter.patient_id and p.organization_id=encounter.organization_id
        and p.branch_id=site and p.kind=item_kind for update;
    if not found or exists(select 1 from public.care_patient_registry p where p.replaces=previous) then raise check_violation; end if;
  end if;
  insert into public.care_patient_registry(visit_id,patient_id,organization_id,branch_id,kind,substance,state,details,severity,source,recorded_by,replaces)
    values(visit,encounter.patient_id,encounter.organization_id,site,item_kind,trim(item_substance),item_state,trim(item_details),item_severity,item_source,auth.uid(),previous)
    returning id into item;
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id)
    values(encounter.organization_id,auth.uid(),case when previous is null then 'Patient registry entry recorded' else 'Patient registry reconciled' end,item);
end;
$$;
revoke all on function public.care_patient_registry_for_visit(uuid),
  public.care_save_patient_registry(uuid,text,text,text,text,text,text,uuid) from public,anon;
grant execute on function public.care_patient_registry_for_visit(uuid),
  public.care_save_patient_registry(uuid,text,text,text,text,text,text,uuid) to authenticated;
