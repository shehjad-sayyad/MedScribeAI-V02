create function public.care_visit_timeline(visit uuid)
returns table(id uuid,event text,created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select e.id,e.event,e.created_at from public.clinic_admin_audit e
  where public.care_is_visit_doctor(visit) and (
    e.resource_id=visit or exists(select 1 from public.care_records r where r.visit_id=visit and r.id=e.resource_id)
  )
  order by e.created_at,e.id limit 50
$$;

create function public.care_clinic_trends(target uuid)
returns table(local_day date, appointments bigint, completed bigint, registrations bigint)
language sql stable security definer set search_path = '' as $$
  select d.day::date,
    (select count(*) from public.care_visit_list v where v.organization_id=o.id
      and v.starts_at >= (d.day at time zone o.clinic_timezone)
      and v.starts_at < ((d.day + interval '1 day') at time zone o.clinic_timezone)),
    (select count(*) from public.care_visit_list v where v.organization_id=o.id and v.status='completed'
      and v.starts_at >= (d.day at time zone o.clinic_timezone)
      and v.starts_at < ((d.day + interval '1 day') at time zone o.clinic_timezone)),
    (select count(*) from public.care_patients p where p.organization_id=o.id
      and p.created_at >= (d.day at time zone o.clinic_timezone)
      and p.created_at < ((d.day + interval '1 day') at time zone o.clinic_timezone))
  from public.organizations o
  cross join lateral generate_series(
    (now() at time zone o.clinic_timezone)::date::timestamp - interval '6 days',
    (now() at time zone o.clinic_timezone)::date::timestamp, interval '1 day'
  ) as d(day)
  where o.id=target and public.can_manage_clinic(target) and public.has_organization_permission(target,'analytics.read')
  order by d.day
$$;
revoke execute on function public.care_visit_timeline(uuid),public.care_clinic_trends(uuid) from public,anon;
grant execute on function public.care_visit_timeline(uuid),public.care_clinic_trends(uuid) to authenticated;
