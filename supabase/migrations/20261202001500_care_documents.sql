insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('care-private','care-private',false,8388608,array['application/pdf','image/png','image/jpeg','audio/webm'])
on conflict (id) do nothing;

create table public.care_audio_consent (
  visit_id uuid primary key references public.care_appointments(id),
  clinician_id uuid not null references public.profiles(id),
  confirmed_at timestamptz not null default now()
);
alter table public.care_audio_consent enable row level security;
revoke all on public.care_audio_consent from anon,authenticated;

create function public.care_confirm_audio_consent(visit uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  if not public.care_is_visit_doctor(visit) then raise insufficient_privilege; end if;
  select organization_id into target from public.care_appointments where id=visit and status='in_consultation';
  if not found then raise check_violation; end if;
  insert into public.care_audio_consent(visit_id,clinician_id) values(visit,auth.uid()) on conflict (visit_id) do nothing;
  if found then
    insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id) values(target,auth.uid(),'Audio consent recorded',visit);
  end if;
end;
$$;

create function public.care_document_access(object_path text, operation text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare visit uuid; group_name text; visit_status text;
begin
  if object_path !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/(patient/(report|reference)|audio/recording)/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.](pdf|png|jpg|webm)$' then return false; end if;
  visit:=split_part(object_path,'/',1)::uuid;
  group_name:=split_part(object_path,'/',2);
  if group_name='audio' then
    if object_path not like '%.webm' or not public.care_is_visit_doctor(visit) then return false; end if;
    return operation in ('read','delete') or (operation='insert'
      and exists(select 1 from public.care_audio_consent c where c.visit_id=visit and c.clinician_id=auth.uid())
      and exists(select 1 from public.care_appointments a where a.id=visit and a.status='in_consultation'));
  end if;
  if object_path like '%.webm' then return false; end if;
  if operation='read' then return public.care_is_visit_doctor(visit) or public.care_owns_visit(visit); end if;
  select status into visit_status from public.care_appointments where id=visit;
  return coalesce(operation in ('insert','delete') and public.care_owns_visit(visit) and visit_status in ('booked','waiting','called'),false);
end;
$$;
revoke execute on function public.care_confirm_audio_consent(uuid),public.care_document_access(text,text) from public,anon;
grant execute on function public.care_confirm_audio_consent(uuid),public.care_document_access(text,text) to authenticated;

create policy care_storage_read on storage.objects for select to authenticated using (bucket_id='care-private' and public.care_document_access(name,'read'));
create policy care_storage_insert on storage.objects for insert to authenticated with check (bucket_id='care-private' and public.care_document_access(name,'insert'));
create policy care_storage_delete on storage.objects for delete to authenticated using (bucket_id='care-private' and public.care_document_access(name,'delete'));

create function public.care_document_list(visit uuid)
returns table(path text,category text,created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select f.name,split_part(f.name,'/',3),f.created_at from storage.objects f
  where f.bucket_id='care-private' and f.name like visit::text||'/%' and public.care_document_access(f.name,'read')
  order by f.created_at desc limit 50
$$;
revoke execute on function public.care_document_list(uuid) from public,anon;
grant execute on function public.care_document_list(uuid) to authenticated;

create function public.care_audit_storage()
returns trigger language plpgsql security definer set search_path = '' as $$
declare entry storage.objects%rowtype; visit uuid; target uuid;
begin
  entry:=case when TG_OP='DELETE' then old else new end;
  if entry.bucket_id='care-private' then
    visit:=split_part(entry.name,'/',1)::uuid;
    select organization_id into target from public.care_appointments where id=visit;
    if found then
      insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id)
        values(target,auth.uid(),case when TG_OP='DELETE' then 'Private file removed' else 'Private file uploaded' end,visit);
    end if;
  end if;
  return entry;
end;
$$;
revoke execute on function public.care_audit_storage() from public,anon,authenticated;
create trigger care_storage_audit after insert or delete on storage.objects for each row execute function public.care_audit_storage();
