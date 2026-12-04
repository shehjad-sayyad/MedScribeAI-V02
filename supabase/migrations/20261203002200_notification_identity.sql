create or replace function public.care_emit_notification()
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
    select target,u.id,message from public.care_patients p join auth.users u on u.id=p.linked_user_id
    where p.id=subject and u.id is distinct from provider;
  return new;
end;
$$;
