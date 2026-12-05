create table public.care_visit_history_entries (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null references public.care_appointments(id),
  category text not null check(category in ('chief_complaint','symptom','symptom_duration','negative_finding',
    'chronic_condition','previous_illness','surgical_history','family_history','social_history','observation')),
  status text not null check(status in ('documented','unknown','uncertain','not_documented')),
  details text not null check(char_length(details)<=2000 and (status<>'documented' or char_length(trim(details))>0)),
  source text not null check(source in ('clinician','patient_report','existing_record')),
  recorded_by uuid not null references public.profiles(id),
  recorded_at timestamptz not null default now(),
  replaces uuid unique references public.care_visit_history_entries(id)
);
create index care_visit_history_entries_scope on public.care_visit_history_entries(visit_id,recorded_at desc,id);
alter table public.care_visit_history_entries enable row level security;
revoke all on public.care_visit_history_entries from public,anon,authenticated;
grant select on public.care_visit_history_entries to authenticated;
create policy assigned_doctor_reads_visit_history on public.care_visit_history_entries
  for select to authenticated using (public.care_is_visit_doctor(visit_id));

create function public.care_save_visit_history(visit uuid, item_category text, item_status text, item_details text, item_source text, previous uuid)
returns void language plpgsql security definer set search_path='' as $$
declare tenant uuid; item_id uuid;
begin
  if not public.care_is_visit_doctor(visit) then raise insufficient_privilege; end if;
  select organization_id into tenant from public.care_appointments
    where id=visit and status in ('in_consultation','completed') for update;
  if tenant is null or exists(select 1 from public.care_records where visit_id=visit and status in ('in_review','approved','released'))
    then raise check_violation; end if;
  if previous is not null and (not exists (
    select 1 from public.care_visit_history_entries h where h.id=previous and h.visit_id=visit and h.category=item_category
  ) or exists(select 1 from public.care_visit_history_entries h where h.replaces=previous)) then raise check_violation; end if;
  insert into public.care_visit_history_entries(visit_id,category,status,details,source,recorded_by,replaces)
    values(visit,item_category,item_status,trim(item_details),item_source,auth.uid(),previous) returning id into item_id;
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id)
    values(tenant,auth.uid(),case when previous is null then 'Clinical history recorded' else 'Clinical history corrected' end,item_id);
end;
$$;
revoke all on function public.care_save_visit_history(uuid,text,text,text,text,uuid) from public,anon;
grant execute on function public.care_save_visit_history(uuid,text,text,text,text,uuid) to authenticated;
