create table public.care_transcript_segments (
  visit_id uuid not null references public.care_appointments(id),
  position integer not null check (position between 1 and 100),
  revision integer not null check (revision > 0),
  speaker text not null check (speaker in ('clinician','patient','interpreter','other','unknown')),
  elapsed_seconds integer check (elapsed_seconds between 0 and 86400),
  original_text text not null check (char_length(original_text) between 1 and 2000 and trim(original_text) <> ''),
  corrected_text text check (char_length(corrected_text) between 1 and 2000 and trim(corrected_text) <> ''),
  recorded_by uuid not null references public.profiles(id),
  recorded_at timestamptz not null default now(),
  primary key (visit_id, position, revision)
);
alter table public.care_transcript_segments enable row level security;
revoke all on public.care_transcript_segments from public, anon, authenticated;
grant select on public.care_transcript_segments to authenticated;
create policy assigned_doctor_reads_transcript on public.care_transcript_segments
  for select to authenticated using (public.care_is_visit_doctor(visit_id));

create function public.care_save_transcript_segment(visit uuid, segment_position integer,
  expected_revision integer, speaker_label text, elapsed integer, original text, correction text)
returns void language plpgsql security definer set search_path='' as $$
declare tenant uuid; previous public.care_transcript_segments;
begin
  if not public.care_is_visit_doctor(visit) then raise insufficient_privilege; end if;
  select organization_id into tenant from public.care_appointments
    where id=visit and status in ('in_consultation','completed') for update;
  if tenant is null or exists (
    select 1 from public.care_records where visit_id=visit and status in ('in_review','approved','released')
  ) then raise check_violation; end if;
  select * into previous from public.care_transcript_segments
    where visit_id=visit and position=segment_position order by revision desc limit 1;
  if expected_revision is distinct from coalesce(previous.revision,0) then
    raise serialization_failure;
  end if;
  insert into public.care_transcript_segments(visit_id,position,revision,speaker,elapsed_seconds,
    original_text,corrected_text,recorded_by)
  values (visit,segment_position,expected_revision+1,speaker_label,elapsed,
    coalesce(previous.original_text,original),nullif(correction,''),auth.uid());
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id)
    values (tenant,auth.uid(),case when expected_revision=0 then 'Transcript segment added'
      else 'Transcript segment revised' end,visit);
end;
$$;
revoke all on function public.care_save_transcript_segment(uuid,integer,integer,text,integer,text,text) from public, anon;
grant execute on function public.care_save_transcript_segment(uuid,integer,integer,text,integer,text,text) to authenticated;

create function public.care_current_transcript_segments(visit uuid)
returns setof public.care_transcript_segments language sql stable security invoker set search_path='' as $$
  select distinct on (position) * from public.care_transcript_segments
    where visit_id=visit order by position, revision desc;
$$;
revoke all on function public.care_current_transcript_segments(uuid) from public, anon;
grant execute on function public.care_current_transcript_segments(uuid) to authenticated;
