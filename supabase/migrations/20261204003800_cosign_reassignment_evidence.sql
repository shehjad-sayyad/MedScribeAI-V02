alter table public.care_notifications drop constraint care_notifications_event_check;
alter table public.care_notifications add constraint care_notifications_event_check
  check (event in ('Appointment booked','Appointment cancelled','Appointment checked in','Medical record released',
    'Clinic invitation available','Independent clinical review assigned','Independent clinical review reassigned'));

create table public.care_cosign_reassignments (
  id bigint generated always as identity primary key,
  task_id uuid not null references public.care_cosign_tasks(id),
  from_reviewer uuid not null references public.profiles(id),
  to_reviewer uuid not null references public.profiles(id),
  actor_id uuid not null references public.profiles(id),
  reason text not null check(char_length(trim(reason)) between 3 and 500),
  happened_at timestamptz not null default now(),
  check(from_reviewer<>to_reviewer)
);
create index care_cosign_reassignments_task on public.care_cosign_reassignments(task_id,id desc);
alter table public.care_cosign_reassignments enable row level security;
revoke all on public.care_cosign_reassignments from public,anon,authenticated;

create function public.care_notify_cosign_assignment()
returns trigger language plpgsql security definer set search_path='' as $$
declare tenant uuid;
begin
  if tg_op='UPDATE' and new.reviewer_id=old.reviewer_id then return new; end if;
  select a.organization_id into tenant
    from public.care_records r join public.care_appointments a on a.id=r.visit_id where r.id=new.record_id;
  if tg_op='UPDATE' then
    insert into public.care_notifications(organization_id,recipient_id,event)
      values(tenant,old.reviewer_id,'Independent clinical review reassigned');
  end if;
  insert into public.care_notifications(organization_id,recipient_id,event)
    values(tenant,new.reviewer_id,'Independent clinical review assigned');
  return new;
end;
$$;
revoke all on function public.care_notify_cosign_assignment() from public,anon,authenticated;
create trigger care_cosign_assignment_notice after insert or update of reviewer_id on public.care_cosign_tasks
  for each row execute function public.care_notify_cosign_assignment();

create function public.care_reassign_cosign(record uuid, expected integer, prior uuid, replacement uuid, reason text)
returns void language plpgsql security definer set search_path='' as $$
declare entry public.care_records%rowtype; assignment public.care_cosign_tasks%rowtype; tenant uuid;
begin
  select * into entry from public.care_records where id=record;
  perform public.care_assert_revision(entry.visit_id,expected);
  select * into entry from public.care_records where id=record;
  select * into assignment from public.care_cosign_tasks
    where record_id=record and revision=expected and decision is null for update;
  if entry.status<>'in_review' or entry.revision<>expected or assignment.id is null
    or assignment.reviewer_id is distinct from prior then raise serialization_failure; end if;
  if replacement=entry.author_id or replacement=prior or not exists (
    select 1 from public.care_cosign_candidates(entry.visit_id) c where c.id=replacement
  ) then raise check_violation; end if;
  insert into public.care_cosign_reassignments(task_id,from_reviewer,to_reviewer,actor_id,reason)
    values(assignment.id,prior,replacement,auth.uid(),trim(reason));
  update public.care_cosign_tasks set reviewer_id=replacement,assigned_at=now() where id=assignment.id;
  select organization_id into tenant from public.care_appointments where id=entry.visit_id;
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id)
    values(tenant,auth.uid(),'Clinical reviewer reassigned',record);
end;
$$;

create function public.care_cosign_assignment_details(record uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'reviewer', (
      select t.reviewer_id
      from public.care_cosign_tasks t where t.record_id=r.id and t.revision=r.revision and t.decision is null
    ),
    'history', coalesce((
      select jsonb_agg(jsonb_build_object('id',e.id,'reason',e.reason,'happened_at',e.happened_at) order by e.id desc)
      from (
        select h.id,h.reason,h.happened_at
        from public.care_cosign_reassignments h join public.care_cosign_tasks t on t.id=h.task_id
        where t.record_id=r.id order by h.id desc limit 20
      ) e
    ),'[]'::jsonb)
  )
  from public.care_records r where r.id=record and public.care_is_visit_doctor(r.visit_id)
$$;

create function public.care_cosign_evidence(task uuid)
returns table(claim_id uuid,section text,claim_text text,decision text,review_revision integer,
  source_kind text,source_reference text,source_excerpt text,span_start integer,span_length integer,
  document_page integer,correction text,reviewed_at timestamptz)
language sql stable security definer set search_path='' as $$
  select c.id,c.section,c.claim_text,h.decision,h.revision,h.source_kind,
    case when h.source_kind='intake' then h.source_locator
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

revoke all on function public.care_reassign_cosign(uuid,integer,uuid,uuid,text),
  public.care_cosign_assignment_details(uuid),public.care_cosign_evidence(uuid) from public,anon;
grant execute on function public.care_reassign_cosign(uuid,integer,uuid,uuid,text),
  public.care_cosign_assignment_details(uuid),public.care_cosign_evidence(uuid) to authenticated;
