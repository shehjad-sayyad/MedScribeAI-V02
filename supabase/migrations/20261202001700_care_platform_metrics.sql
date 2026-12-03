create index care_appointments_org_created on public.care_appointments(organization_id,created_at desc);
create index care_appointments_org_status on public.care_appointments(organization_id,status);
create index care_patients_org_branch_name on public.care_patients(organization_id,branch_id,name,id);

create function public.care_platform_activity()
returns table(bookings bigint, completed bigint, released bigint)
language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.care_appointments a where a.created_at>=now()-interval '30 days'),
    (select count(*) from public.care_appointments a where a.created_at>=now()-interval '30 days' and a.status='completed'),
    (select count(*) from public.care_records r where r.released_at>=now()-interval '30 days')
  where public.can_review_organization_requests()
$$;
revoke execute on function public.care_platform_activity() from public,anon;
grant execute on function public.care_platform_activity() to authenticated;

create function public.care_branch_activity(target uuid, branch uuid)
returns table(appointments bigint, waiting bigint, arrived bigint, completed bigint, cancelled bigint, available_doctors bigint)
language sql stable security invoker set search_path = '' as $$
  select count(*),
    count(*) filter (where a.status in ('waiting','called')),
    count(*) filter (where a.checked_in_at is not null),
    count(*) filter (where a.status='completed'),
    count(*) filter (where a.status='cancelled'),
    (select count(distinct available.doctor_id) from public.care_open_slots(target,branch) available)
  from public.care_visit_list a join public.organizations o on o.id=a.organization_id
  where a.organization_id=target and a.branch_id=branch
    and a.starts_at>=((now() at time zone o.clinic_timezone)::date::timestamp at time zone o.clinic_timezone)
    and a.starts_at<(((now() at time zone o.clinic_timezone)::date+1)::timestamp at time zone o.clinic_timezone)
  having public.care_has_role(target,branch,'RECEPTIONIST') or public.care_has_role(target,branch,'DOCTOR')
$$;
revoke execute on function public.care_branch_activity(uuid,uuid) from public,anon;
grant execute on function public.care_branch_activity(uuid,uuid) to authenticated;
