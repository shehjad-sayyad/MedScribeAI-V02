create table public.care_evidence_reviews (
  id uuid primary key default gen_random_uuid(),
  record_id uuid not null references public.care_records(id),
  revision integer not null,
  section text not null check(section in ('subjective','objective','assessment','plan')),
  reviewed_text text not null,
  source_field text not null check(source_field in ('complaint','symptoms','history','allergies','medications','transcript','none')),
  source_text text,
  decision text not null check(decision in ('supported','unsupported','contradictory','uncertain','not_yet_verified')),
  explanation text not null check(char_length(explanation)<=1000),
  reviewer_id uuid not null references public.profiles(id),
  reviewed_at timestamptz not null default now()
);
create index care_evidence_reviews_record on public.care_evidence_reviews(record_id,reviewed_at desc,id);
alter table public.care_evidence_reviews enable row level security;
revoke all on public.care_evidence_reviews from public,anon,authenticated;
grant select on public.care_evidence_reviews to authenticated;
create policy care_evidence_reviews_assigned_doctor on public.care_evidence_reviews for select to authenticated using (
  exists(select 1 from public.care_records r where r.id=record_id and public.care_is_visit_doctor(r.visit_id))
);

create function public.care_review_evidence(record uuid, expected_revision integer, soap_section text, source text, state text, note text)
returns void language plpgsql security definer set search_path='' as $$
declare
  entry public.care_records%rowtype;
  excerpt text;
  note_text text;
begin
  select * into entry from public.care_records where id=record;
  if entry.id is null or not public.care_is_visit_doctor(entry.visit_id) then raise insufficient_privilege; end if;
  perform public.care_assert_revision(entry.visit_id,expected_revision);
  select * into entry from public.care_records where id=record;
  if entry.revision<>expected_revision or entry.status not in ('draft','in_review')
      or exists(select 1 from public.care_records r where r.visit_id=entry.visit_id and r.version>entry.version)
  then raise serialization_failure using message='The record is no longer editable'; end if;
  note_text := to_jsonb(entry)->>soap_section;
  if soap_section not in ('subjective','objective','assessment','plan') or coalesce(trim(note_text),'')='' then
    raise check_violation using message='Select a saved SOAP section with text';
  end if;
  if source='transcript' then
    excerpt:=entry.transcript;
  elsif source in ('complaint','symptoms','history','allergies','medications') then
    select to_jsonb(i)->>source into excerpt from public.care_intake i where i.visit_id=entry.visit_id;
  elsif source is distinct from 'none' then
    raise check_violation using message='Select an available source';
  end if;
  if (source<>'none' and coalesce(trim(excerpt),'')='') or (state='supported' and source='none') then
    raise check_violation using message='Select available evidence for this review';
  end if;
  insert into public.care_evidence_reviews(record_id,revision,section,reviewed_text,source_field,source_text,decision,explanation,reviewer_id)
  values(entry.id,entry.revision,soap_section,note_text,source,excerpt,state,trim(note),auth.uid());
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id)
  select organization_id,auth.uid(),'Clinical evidence reviewed',entry.id from public.care_appointments where id=entry.visit_id;
end;
$$;
revoke all on function public.care_review_evidence(uuid,integer,text,text,text,text) from public,anon;
grant execute on function public.care_review_evidence(uuid,integer,text,text,text,text) to authenticated;
