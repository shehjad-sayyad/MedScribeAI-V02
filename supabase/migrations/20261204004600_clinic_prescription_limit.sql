alter table public.organizations add column prescription_item_limit integer not null default 5
  check (prescription_item_limit between 1 and 5);

create function public.care_set_prescription_limit(target uuid, item_limit integer)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform public.lock_clinic(target);
  update public.organizations set prescription_item_limit=item_limit where id=target;
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id)
    values(target,auth.uid(),'Prescription item limit changed',target);
end;
$$;

create function public.care_prescription_limit(visit uuid)
returns integer language sql stable security definer set search_path='' as $$
  select o.prescription_item_limit from public.care_appointments a
  join public.organizations o on o.id=a.organization_id
  where a.id=visit and public.care_is_visit_doctor(a.id)
$$;

create function public.care_enforce_prescription_limit()
returns trigger language plpgsql security definer set search_path='' as $$
declare configured_limit integer;
begin
  select o.prescription_item_limit into configured_limit from public.care_appointments a
    join public.organizations o on o.id=a.organization_id where a.id=new.visit_id for share of o;
  if jsonb_array_length(new.medications)>greatest(configured_limit,jsonb_array_length(old.medications)) then
    raise check_violation using message='Prescription exceeds the clinic medication limit';
  end if;
  return new;
end;
$$;

create trigger care_prescription_limit_guard before update of medications on public.care_records
  for each row execute function public.care_enforce_prescription_limit();

revoke all on function public.care_set_prescription_limit(uuid,integer),
  public.care_prescription_limit(uuid),public.care_enforce_prescription_limit() from public,anon,authenticated;
grant execute on function public.care_set_prescription_limit(uuid,integer),public.care_prescription_limit(uuid) to authenticated;
