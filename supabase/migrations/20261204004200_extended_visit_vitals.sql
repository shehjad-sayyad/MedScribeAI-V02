alter table public.care_visit_vitals
  add column height_cm numeric(5,1) check(height_cm between 20 and 300),
  add column weight_kg numeric(5,1) check(weight_kg between 0.1 and 700),
  add column measurement_source text not null default 'not_documented'
    check(measurement_source in ('clinician_measured','patient_report','existing_record','not_documented')),
  add column replaces uuid unique references public.care_visit_vitals(id),
  add column bmi numeric generated always as (
    case when height_cm > 0 and weight_kg is not null
      then round(weight_kg * 10000 / (height_cm * height_cm),1)
    end
  ) stored,
  drop constraint care_visit_vitals_check1,
  add constraint care_visit_vitals_has_measurement
    check(num_nonnulls(systolic_mmhg,pulse_bpm,temperature_c,oxygen_percent,respiratory_rate,height_cm,weight_kg)>0);

create function public.care_record_extended_vitals(visit uuid, systolic integer, diastolic integer, pulse integer,
  temperature numeric, oxygen integer, breaths integer, height numeric, weight numeric, source text, previous uuid)
returns void language plpgsql security definer set search_path='' as $$
declare tenant uuid;
begin
  if not public.care_is_visit_doctor(visit) then raise insufficient_privilege; end if;
  select organization_id into tenant from public.care_appointments
    where id=visit and status in ('in_consultation','completed') for update;
  if not found or exists(select 1 from public.care_records where visit_id=visit and status in ('approved','released'))
    then raise check_violation; end if;
  if previous is not null and (
    not exists(select 1 from public.care_visit_vitals v where v.id=previous and v.visit_id=visit)
    or exists(select 1 from public.care_visit_vitals v where v.replaces=previous)
  ) then raise check_violation; end if;
  insert into public.care_visit_vitals(visit_id,measured_by,systolic_mmhg,diastolic_mmhg,pulse_bpm,temperature_c,
    oxygen_percent,respiratory_rate,height_cm,weight_kg,measurement_source,replaces)
    values(visit,auth.uid(),systolic,diastolic,pulse,temperature,oxygen,breaths,height,weight,source,previous);
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id)
    values(tenant,auth.uid(),case when previous is null then 'Visit vitals recorded' else 'Visit vitals corrected' end,visit);
end;
$$;

create or replace function public.care_record_vitals(visit uuid,systolic integer,diastolic integer,pulse integer,
  temperature numeric,oxygen integer,breaths integer)
returns void language sql security definer set search_path='' as $$
  select public.care_record_extended_vitals(visit,systolic,diastolic,pulse,temperature,oxygen,breaths,null,null,'not_documented',null)
$$;

revoke all on function public.care_record_extended_vitals(uuid,integer,integer,integer,numeric,integer,integer,numeric,numeric,text,uuid)
  from public,anon;
grant execute on function public.care_record_extended_vitals(uuid,integer,integer,integer,numeric,integer,integer,numeric,numeric,text,uuid)
  to authenticated;
