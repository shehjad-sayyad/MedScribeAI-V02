create table public.care_notification_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  appointment_updates boolean not null default true
);
alter table public.care_notification_preferences enable row level security;
revoke all on public.care_notification_preferences from public,anon,authenticated;
grant select on public.care_notification_preferences to authenticated;
create policy care_own_notification_settings on public.care_notification_preferences for select to authenticated using (user_id=(select auth.uid()));

create function public.save_notification_preferences(appointment_updates_enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or appointment_updates_enabled is null then raise insufficient_privilege; end if;
  insert into public.care_notification_preferences(user_id,appointment_updates) values(auth.uid(),appointment_updates_enabled)
  on conflict(user_id) do update set appointment_updates=excluded.appointment_updates;
end;
$$;
revoke execute on function public.save_notification_preferences(boolean) from public,anon;
grant execute on function public.save_notification_preferences(boolean) to authenticated;

create function public.care_filter_optional_notification()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.event in ('Appointment booked','Appointment cancelled','Appointment checked in')
     and exists(select 1 from public.care_notification_preferences p where p.user_id=new.recipient_id and not p.appointment_updates)
  then return null; end if;
  return new;
end;
$$;
revoke execute on function public.care_filter_optional_notification() from public,anon,authenticated;
create trigger care_optional_notifications before insert on public.care_notifications
 for each row execute function public.care_filter_optional_notification();
