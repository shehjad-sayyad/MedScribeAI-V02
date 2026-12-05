create table public.care_safety_reviews (
  id uuid primary key default gen_random_uuid(),
  record_id uuid not null references public.care_records(id),
  record_revision integer not null check (record_revision > 0),
  category text not null check (category in ('allergy','duplicate','interaction','condition','prescription',
    'consent','evidence','unsupported','contradiction','information')),
  status text not null check (status in ('needs_followup','resolved','not_applicable')),
  source text not null check (char_length(trim(source)) between 1 and 200),
  explanation text not null check (char_length(trim(explanation)) between 1 and 1200),
  claim_id uuid references public.care_claims(id),
  resolution text check (char_length(resolution) <= 1200),
  reviewed_by uuid not null references public.profiles(id),
  reviewed_at timestamptz not null default now(),
  check (status <> 'resolved' or nullif(trim(resolution),'') is not null)
);
create index care_safety_reviews_record_idx on public.care_safety_reviews(record_id, reviewed_at desc,id);
alter table public.care_safety_reviews enable row level security;
revoke all on public.care_safety_reviews from public,anon,authenticated;
grant select on public.care_safety_reviews to authenticated;
create policy care_safety_reviews_author on public.care_safety_reviews
  for select to authenticated using (exists (
    select 1 from public.care_records r where r.id=record_id and public.care_is_visit_doctor(r.visit_id)
  ));

create function public.care_save_safety_review(record uuid, expected_revision integer, review_category text,
  review_status text, source_label text, explanation_text text, claim uuid, resolution_text text, acknowledged boolean)
returns void language plpgsql security definer set search_path='' as $$
declare entry public.care_records; saved uuid;
begin
  select * into entry from public.care_records where id=record;
  perform public.care_assert_revision(entry.visit_id,expected_revision);
  select * into entry from public.care_records where id=record;
  if entry.status<>'draft' or entry.revision<>expected_revision or exists(
    select 1 from public.care_records r where r.visit_id=entry.visit_id and r.version>entry.version
  ) then raise serialization_failure; end if;
  if acknowledged is distinct from true or (claim is not null and not exists(
    select 1 from public.care_claims c where c.id=claim and c.record_id=record
  )) then raise check_violation; end if;
  insert into public.care_safety_reviews(record_id,record_revision,category,status,source,explanation,
    claim_id,resolution,reviewed_by)
  values(record,expected_revision,review_category,review_status,trim(source_label),trim(explanation_text),
    claim,nullif(trim(resolution_text),''),auth.uid()) returning id into saved;
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id)
    select organization_id,auth.uid(),'Clinical safety review recorded',saved
    from public.care_appointments where id=entry.visit_id;
end;
$$;
revoke all on function public.care_save_safety_review(uuid,integer,text,text,text,text,uuid,text,boolean) from public,anon;
grant execute on function public.care_save_safety_review(uuid,integer,text,text,text,text,uuid,text,boolean) to authenticated;
