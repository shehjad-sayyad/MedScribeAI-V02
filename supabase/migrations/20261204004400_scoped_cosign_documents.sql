-- Only current, explicitly cited attachment paths belong in the review scope.
create function public.care_cosign_cited_documents(task uuid)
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
  ) review on review.source_kind='document'
  join storage.objects object on object.bucket_id='care-private' and object.name=review.source_locator
  where (task is null or inbox.task_id=task)
    and review.source_locator like record.visit_id::text||'/patient/%'
$$;

create function public.care_cosign_document_access(object_path text)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.care_cosign_cited_documents(null) citation where citation.path=object_path)
$$;

revoke all on function public.care_cosign_cited_documents(uuid),public.care_cosign_document_access(text) from public,anon;
grant execute on function public.care_cosign_cited_documents(uuid),public.care_cosign_document_access(text) to authenticated;

create policy care_storage_cited_review_read on storage.objects for select to authenticated
  using (bucket_id='care-private' and public.care_cosign_document_access(name));
