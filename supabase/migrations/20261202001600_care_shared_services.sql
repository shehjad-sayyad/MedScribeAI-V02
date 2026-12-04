create table public.care_notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  event text not null check (event in ('Appointment booked','Appointment cancelled','Appointment checked in','Medical record released','Clinic invitation available')),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index care_notification_inbox on public.care_notifications(recipient_id,created_at desc);
alter table public.care_notifications enable row level security;
revoke all on public.care_notifications from anon,authenticated;
grant select on public.care_notifications to authenticated;
-- Use an identity check instead of organizations RLS so patients do not need staff membership.
create function public.care_can_read_notification(note uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.care_notifications n join public.organizations o on o.id=n.organization_id
    where n.id=note and n.recipient_id=auth.uid() and o.status='active' and o.clinic_workspace_enabled)
$$;
revoke execute on function public.care_can_read_notification(uuid) from public,anon;
grant execute on function public.care_can_read_notification(uuid) to authenticated;
create policy care_notification_own on public.care_notifications for select to authenticated using (public.care_can_read_notification(id));

create function public.care_read_notification(note uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.care_can_read_notification(note) then raise insufficient_privilege; end if;
  update public.care_notifications set read_at=coalesce(read_at,now()) where id=note and recipient_id=auth.uid();
end;
$$;
revoke execute on function public.care_read_notification(uuid) from public,anon;
grant execute on function public.care_read_notification(uuid) to authenticated;

create function public.care_emit_notification()
returns trigger language plpgsql security definer set search_path = '' as $$
declare subject uuid; provider uuid; target uuid; message text;
begin
  if TG_TABLE_NAME='care_records' then
    if new.status<>'released' or old.status='released' then return new; end if;
    select organization_id,patient_id into target,subject from public.care_appointments where id=new.visit_id;
    message:='Medical record released';
  elsif TG_TABLE_NAME='clinic_invitations' then
    insert into public.care_notifications(organization_id,recipient_id,event)
      select new.organization_id,u.id,'Clinic invitation available' from auth.users u join public.profiles p on p.id=u.id
      where lower(u.email)=new.email and u.email_confirmed_at is not null;
    return new;
  else
    target:=new.organization_id;
    subject:=new.patient_id;
    if TG_OP='INSERT' then message:='Appointment booked';
    elsif new.status='cancelled' and old.status<>new.status then message:='Appointment cancelled';
    elsif new.status='waiting' and old.status<>new.status then message:='Appointment checked in';
    else return new; end if;
    select doctor_id into provider from public.care_slots where id=new.slot_id;
    insert into public.care_notifications(organization_id,recipient_id,event) values(target,provider,message);
  end if;
  insert into public.care_notifications(organization_id,recipient_id,event)
    select target,u.id,message from public.care_patients p join auth.users u on lower(u.email)=p.email and u.email_confirmed_at is not null
    where p.id=subject and u.id is distinct from provider;
  return new;
end;
$$;
revoke execute on function public.care_emit_notification() from public,anon,authenticated;
create trigger care_visit_notifications after insert or update of status on public.care_appointments for each row execute function public.care_emit_notification();
create trigger care_record_notification after update of status on public.care_records for each row execute function public.care_emit_notification();
create trigger care_invitation_notification after insert on public.clinic_invitations for each row execute function public.care_emit_notification();

create function public.care_clinic_metrics(target uuid)
returns table(patients bigint,bookings bigint,waiting bigint,consultations bigint,completed bigint,cancelled bigint)
language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.care_patients p where p.organization_id=target),
    count(*) filter(where a.created_at>=now()-interval '30 days'),
    count(*) filter(where a.status in ('waiting','called')),
    count(*) filter(where a.status='in_consultation'),
    count(*) filter(where a.status='completed' and a.created_at>=now()-interval '30 days'),
    count(*) filter(where a.status='cancelled' and a.created_at>=now()-interval '30 days')
  from public.care_appointments a where a.organization_id=target
  having public.can_manage_clinic(target) and public.has_organization_permission(target,'analytics.read')
$$;
revoke execute on function public.care_clinic_metrics(uuid) from public,anon;
grant execute on function public.care_clinic_metrics(uuid) to authenticated;
