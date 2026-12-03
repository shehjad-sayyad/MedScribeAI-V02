create table public.care_claims (
  id uuid primary key default gen_random_uuid(),
  record_id uuid not null references public.care_records(id),
  section text not null check(section in ('subjective','objective','assessment','plan')),
  claim_text text not null check(char_length(claim_text) between 1 and 1000),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique(record_id,section,claim_text)
);

create table public.care_claim_reviews (
  id bigint generated always as identity primary key,
  claim_id uuid not null references public.care_claims(id),
  revision integer not null,
  decision text not null check(decision in ('supported','unsupported','contradictory','uncertain','corrected')),
  correction text check(char_length(correction)<=1000),
  source_kind text check(source_kind in ('intake','transcript','document')),
  source_locator text check(char_length(source_locator)<=500),
  source_excerpt text,
  span_start integer,
  span_length integer,
  document_page integer,
  note text not null check(char_length(note)<=1000),
  reviewer_id uuid not null references public.profiles(id),
  reviewed_at timestamptz not null default now()
);
create index care_claim_review_latest on public.care_claim_reviews(claim_id,id desc);
alter table public.care_claims enable row level security;
alter table public.care_claim_reviews enable row level security;
revoke all on public.care_claims,public.care_claim_reviews from public,anon,authenticated;
grant select on public.care_claims,public.care_claim_reviews to authenticated;
create policy assigned_claim_reader on public.care_claims for select to authenticated using (
  exists(select 1 from public.care_records r where r.id=record_id and public.care_is_visit_doctor(r.visit_id))
);
create policy assigned_claim_review_reader on public.care_claim_reviews for select to authenticated using (
  exists(select 1 from public.care_claims c where c.id=claim_id)
);

create function public.care_register_claim(record uuid, expected_revision integer, soap_section text, excerpt text)
returns uuid language plpgsql security definer set search_path='' as $$
declare entry public.care_records%rowtype; saved uuid;
begin
  select * into entry from public.care_records where id=record;
  perform public.care_assert_revision(entry.visit_id,expected_revision);
  select * into entry from public.care_records where id=record;
  if entry.revision<>expected_revision or entry.status<>'draft'
     or exists(select 1 from public.care_records r where r.visit_id=entry.visit_id and r.version>entry.version)
  then raise serialization_failure; end if;
  if soap_section not in ('subjective','objective','assessment','plan') or coalesce(trim(excerpt),'')=''
     or strpos(to_jsonb(entry)->>soap_section,trim(excerpt))=0 then raise check_violation; end if;
  if (select count(*) from public.care_claims where record_id=record)>=50 then raise check_violation; end if;
  insert into public.care_claims(record_id,section,claim_text,created_by)
    values(record,soap_section,trim(excerpt),auth.uid()) returning id into saved;
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id)
    select organization_id,auth.uid(),'Clinical claim registered',saved from public.care_appointments where id=entry.visit_id;
  return saved;
end;
$$;

create function public.care_decide_claim(claim uuid, expected_revision integer, state text, kind text, locator text,
  start_at integer, span_size integer, page_number integer, correction_text text, explanation text)
returns void language plpgsql security definer set search_path='' as $$
declare entry public.care_records%rowtype; item public.care_claims%rowtype; excerpt text;
begin
  select * into item from public.care_claims where id=claim;
  select * into entry from public.care_records where id=item.record_id;
  perform public.care_assert_revision(entry.visit_id,expected_revision);
  select * into entry from public.care_records where id=item.record_id;
  if entry.revision<>expected_revision or entry.status<>'draft'
     or exists(select 1 from public.care_records r where r.visit_id=entry.visit_id and r.version>entry.version)
  then raise serialization_failure; end if;
  if state='corrected' then
    if strpos(to_jsonb(entry)->>item.section,item.claim_text)>0
       or coalesce(trim(correction_text),'')='' or strpos(to_jsonb(entry)->>item.section,trim(correction_text))=0
    then raise check_violation; end if;
  elsif strpos(to_jsonb(entry)->>item.section,item.claim_text)=0 or correction_text is not null then
    raise check_violation;
  end if;
  if kind='intake' and locator in ('complaint','symptoms','history','allergies','medications','duration') then
    select to_jsonb(i)->>locator into excerpt from public.care_intake i where i.visit_id=entry.visit_id;
    if coalesce(trim(excerpt),'')='' then raise check_violation; end if;
  elsif kind='transcript' then
    if start_at is null or start_at<1 or span_size is null or span_size not between 1 and 1000
       or start_at>char_length(entry.transcript)-span_size+1 then raise check_violation; end if;
    excerpt:=substring(entry.transcript from start_at for span_size);
    if trim(excerpt)='' then raise check_violation; end if;
  elsif kind='document' then
    if not exists(select 1 from public.care_document_list(entry.visit_id) d where d.path=locator)
       or (page_number is not null and (page_number<1 or locator not like '%.pdf')) then raise check_violation; end if;
  elsif kind is not null then raise check_violation;
  end if;
  if state='supported' and kind is null then raise check_violation; end if;
  if (kind is distinct from 'transcript' and (start_at is not null or span_size is not null))
     or (kind is distinct from 'document' and page_number is not null) then raise check_violation; end if;
  insert into public.care_claim_reviews(claim_id,revision,decision,correction,source_kind,source_locator,source_excerpt,
    span_start,span_length,document_page,note,reviewer_id)
  values(claim,entry.revision,state,trim(correction_text),kind,
    case when kind in ('intake','document') then locator end,excerpt,start_at,span_size,page_number,trim(explanation),auth.uid());
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id)
    select organization_id,auth.uid(),'Clinical claim decision saved',claim from public.care_appointments where id=entry.visit_id;
end;
$$;

create or replace function public.care_advance_record_revision(record_id uuid, expected_revision integer, next_status text)
returns void language plpgsql security definer set search_path='' as $$
declare entry public.care_records%rowtype;
begin
  select * into entry from public.care_records where id=record_id;
  perform public.care_assert_revision(entry.visit_id,expected_revision);
  select * into entry from public.care_records where id=record_id;
  if entry.revision<>expected_revision then raise serialization_failure; end if;
  if next_status='in_review' and exists (
    select 1 from public.care_claims c
    left join lateral (select decision,revision from public.care_claim_reviews r where r.claim_id=c.id order by id desc limit 1) latest on true
    where c.record_id=entry.id and (
      latest.revision is distinct from entry.revision
      or latest.decision is distinct from (case when strpos(to_jsonb(entry)->>c.section,c.claim_text)>0 then 'supported' else 'corrected' end)
    )
  ) then raise check_violation using message='Resolve registered claims against the current draft before review'; end if;
  perform public.care_advance_record(record_id,next_status);
end;
$$;

revoke all on function public.care_register_claim(uuid,integer,text,text),public.care_decide_claim(uuid,integer,text,text,text,integer,integer,integer,text,text) from public,anon;
grant execute on function public.care_register_claim(uuid,integer,text,text),public.care_decide_claim(uuid,integer,text,text,text,integer,integer,integer,text,text) to authenticated;
