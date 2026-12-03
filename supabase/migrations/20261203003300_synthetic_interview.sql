create table public.care_interview_banks (
  version integer primary key check(version>0),
  questions jsonb not null check(jsonb_typeof(questions)='array' and jsonb_array_length(questions) between 1 and 30)
);
insert into public.care_interview_banks values (1, '[
 {"key":"has_notes","prompt":{"en":"Did you prepare notes for this visit?","hi":"क्या आपने इस मुलाक़ात के लिए नोट तैयार किए?","mr":"या भेटीसाठी तुम्ही नोंदी तयार केल्या आहेत का?"},"options":["yes","no"]},
 {"key":"notes_format","prompt":{"en":"What format are your notes in?","hi":"आपके नोट किस प्रारूप में हैं?","mr":"तुमच्या नोंदी कोणत्या स्वरूपात आहेत?"},"options":["written","verbal"],"when":{"key":"has_notes","value":"yes"}},
 {"key":"needs_assistance","prompt":{"en":"Would you like help preparing your notes?","hi":"क्या आप नोट तैयार करने में सहायता चाहते हैं?","mr":"नोंदी तयार करण्यासाठी तुम्हाला मदत हवी आहे का?"},"options":["yes","no"],"when":{"key":"has_notes","value":"no"}}
]'::jsonb);
alter table public.care_interview_banks enable row level security;
revoke all on public.care_interview_banks from public,anon,authenticated;
grant select on public.care_interview_banks to authenticated;
create policy interview_bank_read on public.care_interview_banks for select to authenticated using (true);

create table public.care_interview_runs (
  id bigint generated always as identity primary key,
  visit_id uuid not null references public.care_appointments(id),
  bank_version integer not null references public.care_interview_banks(version),
  answers jsonb not null,
  actor_id uuid not null references public.profiles(id),
  override_reason text,
  saved_at timestamptz not null default now()
);
create index interview_history on public.care_interview_runs(visit_id,id desc);
alter table public.care_interview_runs enable row level security;
revoke all on public.care_interview_runs from public,anon,authenticated;
create function public.care_interview_history(visit uuid)
returns table(id bigint,bank_version integer,answers jsonb,override_reason text,saved_at timestamptz)
language sql stable security definer set search_path='' as $$
  select r.id,r.bank_version,r.answers,
    case when public.care_is_visit_doctor(visit) then r.override_reason end,r.saved_at
  from public.care_interview_runs r where r.visit_id=visit
    and (public.care_owns_visit(visit) or public.care_is_visit_doctor(visit))
  order by r.id desc limit 10
$$;
revoke all on function public.care_interview_history(uuid) from public,anon;
grant execute on function public.care_interview_history(uuid) to authenticated;

create function public.care_save_interview(visit uuid, bank integer, previous bigint, responses jsonb, reason text)
returns void language plpgsql security definer set search_path='' as $$
declare
  appointment public.care_appointments%rowtype;
  latest public.care_interview_runs%rowtype;
  question jsonb;
  visible_answers jsonb := '{}'::jsonb;
  actual text;
  key text;
begin
  if not (public.care_owns_visit(visit) or public.care_is_visit_doctor(visit)) then raise insufficient_privilege; end if;
  select * into appointment from public.care_appointments where id=visit for update;
  select * into latest from public.care_interview_runs where visit_id=visit order by id desc limit 1;
  if coalesce(latest.id,0) is distinct from previous then raise serialization_failure; end if;
  if reason is null then
    if not public.care_owns_visit(visit) or appointment.status not in ('booked','waiting','called') then raise insufficient_privilege; end if;
  elsif not public.care_is_visit_doctor(visit) or appointment.status not in ('in_consultation','completed') then
    raise insufficient_privilege;
  elsif char_length(trim(reason)) not between 3 and 500 then raise check_violation;
  end if;
  if jsonb_typeof(responses) is distinct from 'object'
    or bank is distinct from coalesce(latest.bank_version,(select max(version) from public.care_interview_banks))
  then raise check_violation; end if;
  for question in select jsonb_array_elements(questions) from public.care_interview_banks where version=bank loop
    key:=question->>'key';
    if question ? 'when' and (visible_answers->>(question->'when'->>'key')) is distinct from (question->'when'->>'value') then continue; end if;
    actual:=responses->>key;
    if actual is null or not (question->'options' ? actual) then raise check_violation using message='Complete each visible interview question'; end if;
    visible_answers:=visible_answers||jsonb_build_object(key,actual);
  end loop;
  if responses is distinct from visible_answers then raise check_violation using message='Interview answers must match the visible branch'; end if;
  insert into public.care_interview_runs(visit_id,bank_version,answers,actor_id,override_reason)
    values(visit,bank,visible_answers,auth.uid(),trim(reason));
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id)
    values(appointment.organization_id,auth.uid(),case when reason is null then 'Interview answers saved' else 'Clinician interview override saved' end,visit);
end;
$$;
revoke all on function public.care_save_interview(uuid,integer,bigint,jsonb,text) from public,anon;
grant execute on function public.care_save_interview(uuid,integer,bigint,jsonb,text) to authenticated;
