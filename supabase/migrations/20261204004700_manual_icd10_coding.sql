create table public.care_diagnosis_codes (
  id uuid primary key default gen_random_uuid(),
  record_id uuid not null references public.care_records(id),
  record_revision integer not null check (record_revision > 0),
  code text not null check (code ~ '^[A-Z][0-9][0-9A-Z]([.][0-9A-Z]{1,4})?$'),
  description text not null check (char_length(trim(description)) between 1 and 300),
  system text not null check (system in ('ICD-10','ICD-10-CM')),
  terminology_version text not null check (char_length(trim(terminology_version)) between 1 and 50),
  claim_id uuid not null references public.care_claims(id),
  replaces uuid unique references public.care_diagnosis_codes(id),
  confirmed_by uuid not null references public.profiles(id),
  confirmed_at timestamptz not null default now()
);

create index care_diagnosis_codes_record_idx
  on public.care_diagnosis_codes(record_id, confirmed_at desc, id);
alter table public.care_diagnosis_codes enable row level security;
revoke all on public.care_diagnosis_codes from public,anon,authenticated;
grant select on public.care_diagnosis_codes to authenticated;
create policy care_diagnosis_codes_doctor on public.care_diagnosis_codes
  for select to authenticated using (exists (
    select 1 from public.care_records r
    where r.id=record_id and public.care_is_visit_doctor(r.visit_id)
  ));

create function public.care_confirm_diagnosis(record uuid, expected_revision integer,
  code_text text, description_text text, coding_system text, edition text, claim uuid,
  previous uuid, confirmed boolean)
returns void language plpgsql security definer set search_path='' as $$
declare entry public.care_records; saved uuid;
begin
  select * into entry from public.care_records where id=record;
  perform public.care_assert_revision(entry.visit_id,expected_revision);
  select * into entry from public.care_records where id=record;
  if entry.status<>'draft' or entry.revision<>expected_revision or exists(
    select 1 from public.care_records r where r.visit_id=entry.visit_id and r.version>entry.version
  ) then raise serialization_failure; end if;
  if confirmed is distinct from true or not exists(
    select 1 from public.care_claims c where c.id=claim and c.record_id=record
  ) then raise check_violation; end if;
  if previous is not null and (
    not exists(select 1 from public.care_diagnosis_codes d where d.id=previous and d.record_id=record)
    or exists(select 1 from public.care_diagnosis_codes d where d.replaces=previous)
  ) then raise check_violation; end if;
  if exists(
    select 1 from public.care_diagnosis_codes d where d.record_id=record
      and d.id is distinct from previous and d.code=upper(trim(code_text))
      and d.system=coding_system and d.terminology_version=trim(edition)
      and not exists(select 1 from public.care_diagnosis_codes correction where correction.replaces=d.id)
  ) then raise check_violation; end if;
  insert into public.care_diagnosis_codes(record_id,record_revision,code,description,system,
    terminology_version,claim_id,replaces,confirmed_by)
  values(record,expected_revision,upper(trim(code_text)),trim(description_text),coding_system,
    trim(edition),claim,previous,auth.uid()) returning id into saved;
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id)
    select organization_id,auth.uid(),case when previous is null then 'Diagnosis code confirmed'
      else 'Diagnosis code corrected' end,saved from public.care_appointments where id=entry.visit_id;
end;
$$;

revoke all on function public.care_confirm_diagnosis(uuid,integer,text,text,text,text,uuid,uuid,boolean) from public,anon;
grant execute on function public.care_confirm_diagnosis(uuid,integer,text,text,text,text,uuid,uuid,boolean) to authenticated;
