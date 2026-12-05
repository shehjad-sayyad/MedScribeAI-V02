create table public.care_visit_vitals (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null references public.care_appointments(id),
  measured_by uuid not null references public.profiles(id),
  recorded_at timestamptz not null default now(),
  systolic_mmhg smallint check (systolic_mmhg between 1 and 400),
  diastolic_mmhg smallint check (diastolic_mmhg between 1 and 400),
  pulse_bpm smallint check (pulse_bpm between 1 and 400),
  temperature_c numeric(4,1) check (temperature_c between 1 and 80),
  oxygen_percent smallint check (oxygen_percent between 0 and 100),
  respiratory_rate smallint check (respiratory_rate between 1 and 300),
  check ((systolic_mmhg is null) = (diastolic_mmhg is null)),
  check (num_nonnulls(systolic_mmhg, pulse_bpm, temperature_c, oxygen_percent, respiratory_rate) > 0)
);

create index care_visit_vitals_visit_time on public.care_visit_vitals(visit_id, recorded_at desc, id);
alter table public.care_visit_vitals enable row level security;
revoke all on public.care_visit_vitals from public, anon, authenticated;
grant select on public.care_visit_vitals to authenticated;
create policy assigned_doctor_reads_vitals on public.care_visit_vitals
  for select to authenticated using (public.care_is_visit_doctor(visit_id));

create function public.care_record_vitals(
  visit uuid, systolic integer, diastolic integer, pulse integer,
  temperature numeric, oxygen integer, breaths integer
) returns void language plpgsql security definer set search_path='' as $$
declare tenant uuid;
begin
  select organization_id into tenant from public.care_appointments
    where id=visit and status in ('in_consultation','completed') for update;
  if not public.care_is_visit_doctor(visit) then raise insufficient_privilege; end if;
  if tenant is null or exists(select 1 from public.care_records
     where visit_id=visit and status in ('approved','released')) then raise check_violation; end if;
  insert into public.care_visit_vitals(visit_id,measured_by,systolic_mmhg,diastolic_mmhg,pulse_bpm,temperature_c,oxygen_percent,respiratory_rate)
    values(visit,auth.uid(),systolic,diastolic,pulse,temperature,oxygen,breaths);
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id)
    values(tenant,auth.uid(),'Visit vitals recorded',visit);
end;
$$;
revoke all on function public.care_record_vitals(uuid,integer,integer,integer,numeric,integer,integer) from public,anon;
grant execute on function public.care_record_vitals(uuid,integer,integer,integer,numeric,integer,integer) to authenticated;
