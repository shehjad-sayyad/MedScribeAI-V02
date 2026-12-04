alter table public.clinic_billing_records add column service_description text not null default ''
  check(char_length(service_description)<=500);

create function public.save_clinic_billing_detail(target uuid,bill uuid,label text,amount integer,unit text,state text,description text)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform public.save_clinic_billing(target,bill,label,amount,unit,state);
  update public.clinic_billing_records set service_description=trim(description)
    where organization_id=target and reference=trim(label);
end;
$$;

create function public.clinic_outstanding_balances(target uuid)
returns table(currency text,amount_minor bigint)
language sql stable security invoker set search_path='' as $$
  select b.currency,sum(b.amount_minor) from public.clinic_billing_records b
  where b.organization_id=target and b.status='open'
  group by b.currency order by b.currency
$$;

create function public.clinic_date_report(target uuid, day_from date, day_to date)
returns table(day date,bookings bigint,completed bigint,cancelled bigint,no_show bigint,registrations bigint)
language plpgsql stable security definer set search_path='' as $$
declare zone text;
begin
  if not public.can_manage_clinic(target) or not public.has_organization_permission(target,'analytics.read')
  then raise insufficient_privilege; end if;
  if day_from is null or day_to is null or day_to<day_from or day_to-day_from>90 then raise check_violation; end if;
  select o.clinic_timezone into zone from public.organizations o where o.id=target;
  return query
  with booked as (
    select (s.starts_at at time zone zone)::date local_day,count(*) total,
      count(*) filter(where a.status='completed') done_count,count(*) filter(where a.status='cancelled') cancel_count,
      count(*) filter(where a.status='no_show') no_show_count
    from public.care_slots s join public.care_appointments a on a.slot_id=s.id
    where s.organization_id=target and s.starts_at >= (day_from::timestamp at time zone zone)
      and s.starts_at < ((day_to+1)::timestamp at time zone zone)
    group by 1
  ), registered as (
    select (p.created_at at time zone zone)::date local_day,count(*) total
    from public.care_patients p where p.organization_id=target
      and p.created_at >= (day_from::timestamp at time zone zone)
      and p.created_at < ((day_to+1)::timestamp at time zone zone)
    group by 1
  )
  select day_from+d.offset_day,coalesce(b.total,0),coalesce(b.done_count,0),coalesce(b.cancel_count,0),
    coalesce(b.no_show_count,0),coalesce(r.total,0)
  from generate_series(0,day_to-day_from) d(offset_day)
  left join booked b on b.local_day=day_from+d.offset_day
  left join registered r on r.local_day=day_from+d.offset_day order by 1;
end;
$$;
revoke execute on function public.save_clinic_billing_detail(uuid,uuid,text,integer,text,text,text),
  public.clinic_outstanding_balances(uuid),public.clinic_date_report(uuid,date,date) from public,anon;
grant execute on function public.save_clinic_billing_detail(uuid,uuid,text,integer,text,text,text),
  public.clinic_outstanding_balances(uuid),public.clinic_date_report(uuid,date,date) to authenticated;
