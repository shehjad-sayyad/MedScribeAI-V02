create table public.care_intake (
  visit_id uuid primary key references public.care_appointments(id),
  complaint text not null check (char_length(complaint) between 2 and 2000),
  symptoms text not null check (char_length(symptoms) <= 4000),
  duration text not null check (char_length(duration) <= 120),
  severity integer not null check (severity between 0 and 10),
  medications text not null check (char_length(medications) <= 4000),
  allergies text not null check (char_length(allergies) <= 4000),
  history text not null check (char_length(history) <= 4000),
  confirmed_at timestamptz not null default now()
);

create table public.care_records (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null references public.care_appointments(id),
  version integer not null check (version > 0),
  status text not null default 'draft' check (status in ('draft','in_review','approved','released')),
  author_id uuid not null references public.profiles(id),
  reviewer_id uuid references public.profiles(id),
  approver_id uuid references public.profiles(id),
  subjective text not null check (char_length(subjective) <= 10000),
  objective text not null check (char_length(objective) <= 10000),
  assessment text not null check (char_length(assessment) <= 10000),
  plan text not null check (char_length(plan) <= 10000),
  transcript text not null check (char_length(transcript) <= 20000),
  medication text not null check (char_length(medication) <= 200),
  dosage text not null check (char_length(dosage) <= 120),
  frequency text not null check (char_length(frequency) <= 120),
  duration text not null check (char_length(duration) <= 120),
  instructions text not null check (char_length(instructions) <= 1000),
  updated_at timestamptz not null default now(),
  approved_at timestamptz,
  released_at timestamptz,
  unique (visit_id,version)
);

create function public.care_owns_visit(visit uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.care_appointments a where a.id=visit and public.care_owns_patient(a.patient_id))
$$;

alter table public.care_intake enable row level security;
alter table public.care_records enable row level security;
revoke all on public.care_intake,public.care_records from anon,authenticated;
grant select on public.care_intake,public.care_records to authenticated;
create policy care_intake_read on public.care_intake for select to authenticated
  using (public.care_is_visit_doctor(visit_id) or public.care_owns_visit(visit_id));
-- Patient reads use a projection without the internal transcript.
create policy care_records_doctor_read on public.care_records for select to authenticated
  using (public.care_is_visit_doctor(visit_id));

create function public.care_released_records()
returns table(id uuid,visit_id uuid,version integer,subjective text,objective text,assessment text,plan text,medication text,dosage text,frequency text,duration text,instructions text,released_at timestamptz, prescriber uuid)
language sql stable security definer set search_path = '' as $$
  select r.id,r.visit_id,r.version,r.subjective,r.objective,r.assessment,r.plan,r.medication,r.dosage,r.frequency,r.duration,r.instructions,r.released_at,r.approver_id
  from public.care_records r where r.status='released' and public.care_owns_visit(r.visit_id)
  order by r.released_at desc limit 50
$$;

create function public.care_save_intake(visit uuid, complaint_text text, symptoms_text text, duration_text text, severity_value integer, medications_text text, allergies_text text, history_text text, consent boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  if consent is distinct from true or not public.care_owns_visit(visit) then raise insufficient_privilege; end if;
  select organization_id into target from public.care_appointments where id=visit and status in ('booked','waiting','called') for update;
  if not found then raise check_violation using message='Intake is closed'; end if;
  insert into public.care_intake values(visit,trim(complaint_text),trim(symptoms_text),trim(duration_text),severity_value,trim(medications_text),trim(allergies_text),trim(history_text),now())
    on conflict(visit_id) do update set complaint=excluded.complaint,symptoms=excluded.symptoms,duration=excluded.duration,severity=excluded.severity,
    medications=excluded.medications,allergies=excluded.allergies,history=excluded.history,confirmed_at=excluded.confirmed_at;
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id) values(target,auth.uid(),'Patient intake confirmed',visit);
end;
$$;

create function public.care_save_record(visit uuid, expected_version integer, subjective_text text, objective_text text, assessment_text text, plan_text text, transcript_text text, medication_text text, dosage_text text, frequency_text text, duration_text text, instructions_text text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare target uuid; latest public.care_records%rowtype; saved uuid;
begin
  if not public.care_is_visit_doctor(visit) then raise insufficient_privilege; end if;
  select organization_id into target from public.care_appointments where id=visit and status in ('in_consultation','completed') for update;
  if not found then raise check_violation using message='Start the encounter before recording notes'; end if;
  select * into latest from public.care_records where visit_id=visit order by version desc limit 1 for update;
  if coalesce(latest.version,0) is distinct from expected_version or latest.status='in_review' then
    raise check_violation using message='Reload the latest record before saving';
  end if;
  if latest.status='draft' then
    update public.care_records set subjective=trim(subjective_text),objective=trim(objective_text),assessment=trim(assessment_text),plan=trim(plan_text),transcript=trim(transcript_text),
      medication=trim(medication_text),dosage=trim(dosage_text),frequency=trim(frequency_text),duration=trim(duration_text),instructions=trim(instructions_text),updated_at=now()
      where id=latest.id returning id into saved;
  else
    insert into public.care_records(visit_id,version,author_id,subjective,objective,assessment,plan,transcript,medication,dosage,frequency,duration,instructions)
      values(visit,coalesce(latest.version,0)+1,auth.uid(),trim(subjective_text),trim(objective_text),trim(assessment_text),trim(plan_text),trim(transcript_text),
        trim(medication_text),trim(dosage_text),trim(frequency_text),trim(duration_text),trim(instructions_text)) returning id into saved;
  end if;
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id) values(target,auth.uid(),'Clinical draft saved',saved);
  return saved;
end;
$$;

create function public.care_advance_record(record_id uuid, next_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare entry public.care_records%rowtype; target uuid;
begin
  select * into entry from public.care_records where id=record_id;
  if entry.id is null or not public.care_is_visit_doctor(entry.visit_id) then raise insufficient_privilege; end if;
  select organization_id into target from public.care_appointments where id=entry.visit_id for update;
  select * into entry from public.care_records where id=record_id for update;
  if not coalesce((entry.status='draft' and next_status='in_review') or
    (entry.status='in_review' and next_status='approved') or (entry.status='approved' and next_status='released'),false)
    or exists (select 1 from public.care_records where visit_id=entry.visit_id and version>entry.version)
  then raise check_violation using message='Clinical record transition denied'; end if;
  if next_status in ('in_review','approved') and (entry.subjective='' or entry.objective='' or entry.assessment='' or entry.plan=''
    or (entry.medication<>'' and (entry.dosage='' or entry.frequency='' or entry.duration='')))
  then raise check_violation using message='Complete SOAP fields and prescription details before review'; end if;

  update public.care_records set status=next_status,updated_at=now(),
    reviewer_id=case when next_status='in_review' then auth.uid() else reviewer_id end,
    approver_id=case when next_status='approved' then auth.uid() else approver_id end,
    approved_at=case when next_status='approved' then now() else approved_at end,
    released_at=case when next_status='released' then now() else released_at end
    where id=record_id;
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id) values(target,auth.uid(),'Clinical record '||next_status,record_id);
end;
$$;

revoke execute on function public.care_owns_visit(uuid),public.care_released_records(),
  public.care_save_intake(uuid,text,text,text,integer,text,text,text,boolean),
  public.care_save_record(uuid,integer,text,text,text,text,text,text,text,text,text,text),public.care_advance_record(uuid,text) from public,anon;
grant execute on function public.care_owns_visit(uuid),public.care_released_records(),
  public.care_save_intake(uuid,text,text,text,integer,text,text,text,boolean),
  public.care_save_record(uuid,integer,text,text,text,text,text,text,text,text,text,text),public.care_advance_record(uuid,text) to authenticated;
