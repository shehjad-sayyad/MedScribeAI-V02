create table public.care_consultation_language (
  visit_id uuid primary key references public.care_appointments(id),
  language text not null check(language in ('en','hi','mr','mul','und')),
  updated_by uuid not null references public.profiles(id),
  updated_at timestamptz not null default now()
);
alter table public.care_consultation_language enable row level security;
revoke all on public.care_consultation_language from public,anon,authenticated;
grant select on public.care_consultation_language to authenticated;
create policy assigned_language_reader on public.care_consultation_language for select to authenticated using (
  public.care_is_visit_doctor(visit_id)
);
create function public.care_set_consultation_language(visit uuid, selected_language text)
returns void language plpgsql security definer set search_path='' as $$
declare tenant uuid;
begin
  if not public.care_is_visit_doctor(visit) then raise insufficient_privilege; end if;
  select organization_id into tenant from public.care_appointments
    where id=visit and status in ('in_consultation','completed') for update;
  if not found or exists(select 1 from public.care_records where visit_id=visit and status in ('approved','released'))
    then raise check_violation; end if;
  insert into public.care_consultation_language(visit_id,language,updated_by)
    values(visit,selected_language,auth.uid())
    on conflict(visit_id) do update set language=excluded.language,updated_by=excluded.updated_by,updated_at=now();
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id)
    values(tenant,auth.uid(),'Consultation language saved',visit);
end;
$$;
revoke all on function public.care_set_consultation_language(uuid,text) from public,anon;
grant execute on function public.care_set_consultation_language(uuid,text) to authenticated;
