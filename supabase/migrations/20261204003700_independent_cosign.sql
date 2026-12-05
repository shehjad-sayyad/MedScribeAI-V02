alter table public.organizations add column clinical_cosign_required boolean not null default false;

create table public.care_cosign_tasks (
  id uuid primary key default gen_random_uuid(),
  record_id uuid not null references public.care_records(id),
  revision integer not null check(revision>0),
  assigned_by uuid not null references public.profiles(id),
  reviewer_id uuid not null references public.profiles(id),
  decision text check(decision in ('approved','changes_requested')),
  review_comment text check(char_length(review_comment)<=2000),
  assigned_at timestamptz not null default now(),
  decided_at timestamptz,
  unique(record_id,revision),
  check(assigned_by<>reviewer_id)
);
create index care_cosign_pending_by_reviewer on public.care_cosign_tasks(reviewer_id,assigned_at) where decision is null;
alter table public.care_cosign_tasks enable row level security;
revoke all on public.care_cosign_tasks from public,anon,authenticated;

create function public.care_set_cosign_policy(target uuid, required boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform public.lock_clinic(target);
  update public.organizations set clinical_cosign_required=required where id=target;
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id)
    values(target,auth.uid(),'Clinical co-sign policy changed',target);
end;
$$;

create function public.care_cosign_candidates(visit uuid)
returns table(id uuid,name text)
language sql stable security definer set search_path='' as $$
  select m.user_id,coalesce(nullif(m.display_name,''),'Doctor '||left(m.user_id::text,8))
  from public.care_appointments a
  join public.care_slots s on s.organization_id=a.organization_id and s.id=a.slot_id
  join public.organization_memberships m on m.organization_id=a.organization_id
  join public.organization_roles r on r.organization_id=m.organization_id and r.id=m.role_id
  join auth.users u on u.id=m.user_id
  where a.id=visit and public.care_is_visit_doctor(visit)
    and m.status='active' and r.protected and r.name='DOCTOR' and m.user_id<>auth.uid()
    and (m.branch_id is null or m.branch_id=s.branch_id)
    and u.email_confirmed_at is not null and coalesce(u.banned_until,'-infinity'::timestamptz)<=now()
  order by 2,1
$$;

create function public.care_submit_cosign(record uuid, expected integer, reviewer uuid)
returns void language plpgsql security definer set search_path='' as $$
declare entry public.care_records%rowtype;
begin
  select * into entry from public.care_records where id=record;
  perform public.care_assert_revision(entry.visit_id,expected);
  select * into entry from public.care_records where id=record;
  if entry.status<>'draft' or entry.revision<>expected or entry.author_id=reviewer
    or not exists(select 1 from public.care_cosign_candidates(entry.visit_id) c where c.id=reviewer)
    then raise check_violation; end if;
  insert into public.care_cosign_tasks(record_id,revision,assigned_by,reviewer_id)
    values(record,expected+1,auth.uid(),reviewer);
  perform public.care_advance_record_revision(record,expected,'in_review');
end;
$$;

create function public.care_enforce_cosign()
returns trigger language plpgsql security definer set search_path='' as $$
declare mandated boolean;
begin
  if new.status=old.status or new.status not in ('in_review','approved') then return new; end if;
  select o.clinical_cosign_required into mandated
    from public.care_appointments a join public.organizations o on o.id=a.organization_id
    where a.id=old.visit_id for share of o;
  if new.status='in_review' and mandated and not exists (
    select 1 from public.care_cosign_tasks t where t.record_id=old.id and t.revision=old.revision+1 and t.decision is null
  ) then raise check_violation using message='Clinic requires an independent reviewer'; end if;
  if new.status='approved' and (
    exists(select 1 from public.care_cosign_tasks t where t.record_id=old.id and t.revision=old.revision)
  ) and not exists (
    select 1 from public.care_cosign_tasks t where t.record_id=old.id and t.revision=old.revision
      and t.decision='approved' and t.reviewer_id=auth.uid() and t.reviewer_id<>old.author_id
  ) then raise insufficient_privilege using message='Independent approval required'; end if;
  return new;
end;
$$;
create trigger care_record_cosign_guard before update of status on public.care_records
for each row execute function public.care_enforce_cosign();

create function public.care_cosign_inbox()
returns table(task_id uuid,revision integer,assigned_at timestamptz,clinic text,branch text,
  version integer,subjective text,objective text,assessment text,plan text,medications jsonb)
language sql stable security definer set search_path='' as $$
  select t.id,t.revision,t.assigned_at,o.name,b.name,r.version,r.subjective,r.objective,r.assessment,r.plan,r.medications
  from public.care_cosign_tasks t
  join public.care_records r on r.id=t.record_id
  join public.care_appointments a on a.id=r.visit_id
  join public.care_slots s on s.organization_id=a.organization_id and s.id=a.slot_id
  join public.clinic_branches b on b.id=s.branch_id
  join public.organizations o on o.id=a.organization_id
  where t.reviewer_id=auth.uid() and r.author_id<>auth.uid()
    and public.care_has_role(a.organization_id,s.branch_id,'DOCTOR')
    and t.decision is null and r.status='in_review' and r.revision=t.revision
  order by t.assigned_at,t.id limit 100
$$;

create function public.care_decide_cosign(task uuid, expected integer, outcome text, note text)
returns void language plpgsql security definer set search_path='' as $$
declare entry public.care_records%rowtype; tenant uuid;
begin
  select r.* into entry from public.care_cosign_tasks t join public.care_records r on r.id=t.record_id where t.id=task;
  select organization_id into tenant from public.care_appointments where id=entry.visit_id for update;
  if not exists(select 1 from public.care_cosign_inbox() i where i.task_id=task and i.revision=expected)
    then raise insufficient_privilege; end if;
  if outcome not in ('approved','changes_requested') or
     (outcome='changes_requested' and coalesce(char_length(trim(note)),0)<3)
    then raise check_violation; end if;
  update public.care_cosign_tasks set decision=outcome, review_comment=nullif(trim(note),''),decided_at=now()
    where id=task;
  if outcome='approved' then
    update public.care_records set status='approved',approver_id=auth.uid(),approved_at=now(),updated_at=now()
      where id=entry.id;
  else
    update public.care_records set status='draft',updated_at=now() where id=entry.id;
  end if;
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id)
    values(tenant,auth.uid(),case when outcome='approved' then 'Clinical co-sign approved' else 'Clinical co-sign changes requested' end,entry.id);
end;
$$;

create function public.care_cosign_history(record uuid)
returns table(revision integer,decision text,review_comment text,assigned_at timestamptz,decided_at timestamptz)
language sql stable security definer set search_path='' as $$
  select t.revision,t.decision,t.review_comment,t.assigned_at,t.decided_at
  from public.care_cosign_tasks t join public.care_records r on r.id=t.record_id
  where t.record_id=record and public.care_is_visit_doctor(r.visit_id)
  order by t.revision desc limit 20
$$;

revoke all on function public.care_enforce_cosign() from public,anon,authenticated;
revoke all on function public.care_set_cosign_policy(uuid,boolean),public.care_cosign_candidates(uuid),
  public.care_submit_cosign(uuid,integer,uuid),public.care_cosign_inbox(),public.care_decide_cosign(uuid,integer,text,text),
  public.care_cosign_history(uuid) from public,anon;
grant execute on function public.care_set_cosign_policy(uuid,boolean),public.care_cosign_candidates(uuid),
  public.care_submit_cosign(uuid,integer,uuid),public.care_cosign_inbox(),public.care_decide_cosign(uuid,integer,text,text),
  public.care_cosign_history(uuid) to authenticated;
