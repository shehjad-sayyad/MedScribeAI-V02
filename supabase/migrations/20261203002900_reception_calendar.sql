create function public.care_calendar_closure_days(target uuid, site uuid, first_day date, after_last_day date)
returns setof date language sql stable security definer set search_path='' as $$
  select c.closure_day
  from public.clinic_closures c
  where public.care_has_role(target,site,'RECEPTIONIST')
    and after_last_day - first_day between 1 and 31
    and c.organization_id=target and c.branch_id=site
    and c.closure_day>=first_day and c.closure_day<after_last_day
  order by c.closure_day
$$;
revoke all on function public.care_calendar_closure_days(uuid,uuid,date,date) from public,anon;
grant execute on function public.care_calendar_closure_days(uuid,uuid,date,date) to authenticated;
