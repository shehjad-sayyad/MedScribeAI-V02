alter table public.care_claim_reviews drop constraint care_claim_reviews_source_kind_check;
alter table public.care_claim_reviews add constraint care_claim_reviews_source_kind_check
  check(source_kind in ('intake','transcript','document','segment','audio'));

create or replace function public.care_decide_claim(claim uuid, expected_revision integer, state text, kind text, locator text,
  start_at integer, span_size integer, page_number integer, correction_text text, explanation text)
returns void language plpgsql security definer set search_path='' as $$
declare entry public.care_records%rowtype; item public.care_claims%rowtype; excerpt text; segment public.care_transcript_segments;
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
  elsif kind='segment' then
    if locator is null or locator !~ '^[1-9][0-9]{0,2}:[1-9][0-9]{0,8}$' then raise check_violation; end if;
    select * into segment from public.care_transcript_segments
      where visit_id=entry.visit_id and position=split_part(locator,':',1)::integer
        and revision=split_part(locator,':',2)::integer;
    if not found then raise check_violation; end if;
    excerpt:=coalesce(segment.corrected_text,segment.original_text);
  elsif kind='audio' then
    if start_at is null or start_at not between 0 and 86400 or not exists (
      select 1 from public.care_document_list(entry.visit_id) d
      where d.path=locator and d.category='recording'
    ) then raise check_violation; end if;
  elsif kind='document' then
    if not exists(select 1 from public.care_document_list(entry.visit_id) d where d.path=locator and d.category<>'recording')
       or (page_number is not null and (page_number<1 or locator not like '%.pdf')) then raise check_violation; end if;
  elsif kind is not null then raise check_violation;
  end if;
  if state='supported' and kind is null then raise check_violation; end if;
  if ((kind is distinct from 'transcript' and span_size is not null)
      or (kind is distinct from 'transcript' and kind is distinct from 'audio' and start_at is not null))
     or (kind is distinct from 'document' and page_number is not null) then raise check_violation; end if;
  insert into public.care_claim_reviews(claim_id,revision,decision,correction,source_kind,source_locator,source_excerpt,
    span_start,span_length,document_page,note,reviewer_id)
  values(claim,entry.revision,state,trim(correction_text),kind,
    case when kind in ('intake','document','segment','audio') then locator end,excerpt,start_at,span_size,page_number,trim(explanation),auth.uid());
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id)
    select organization_id,auth.uid(),'Clinical claim decision saved',claim from public.care_appointments where id=entry.visit_id;
end;
$$;

create or replace function public.care_cosign_cited_documents(task uuid)
returns table(path text, page_number integer)
language sql stable security definer set search_path='' as $$
  select distinct review.source_locator, review.document_page
  from public.care_cosign_inbox() inbox
  join public.care_cosign_tasks t on t.id=inbox.task_id
  join public.care_records record on record.id=t.record_id
  join public.care_claims claim on claim.record_id=record.id
  join lateral (
    select cr.source_kind,cr.source_locator,cr.document_page
    from public.care_claim_reviews cr
    where cr.claim_id=claim.id and cr.revision=inbox.revision-1
    order by cr.id desc limit 1
  ) review on review.source_kind in ('document','audio')
  join storage.objects object on object.bucket_id='care-private' and object.name=review.source_locator
  where (task is null or inbox.task_id=task)
    and ((review.source_kind='document' and review.source_locator like record.visit_id::text||'/patient/%')
      or (review.source_kind='audio' and review.source_locator like record.visit_id::text||'/audio/recording/%.webm'))
$$;

create or replace function public.care_cosign_evidence(task uuid)
returns table(claim_id uuid,section text,claim_text text,decision text,review_revision integer,
  source_kind text,source_reference text,source_excerpt text,span_start integer,span_length integer,
  document_page integer,correction text,reviewed_at timestamptz)
language sql stable security definer set search_path='' as $$
  select c.id,c.section,c.claim_text,h.decision,h.revision,h.source_kind,
    case when h.source_kind='intake' then h.source_locator
      when h.source_kind='segment' then h.source_locator
      when h.source_kind='audio' and exists (
        select 1 from public.care_cosign_cited_documents(task) cited where cited.path=h.source_locator
      ) then h.source_locator
      when h.source_kind='document' then split_part(h.source_locator,'/',3)
    end,
    h.source_excerpt,h.span_start,h.span_length,h.document_page,h.correction,h.reviewed_at
  from public.care_cosign_inbox() i
  join public.care_cosign_tasks t on t.id=i.task_id
  join public.care_claims c on c.record_id=t.record_id
  left join lateral (
    select cr.* from public.care_claim_reviews cr where cr.claim_id=c.id and cr.revision<i.revision
      order by cr.id desc limit 5
  ) h on true
  where i.task_id=task
  order by c.created_at,c.id,h.id desc
$$;
