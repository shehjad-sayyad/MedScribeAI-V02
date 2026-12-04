create function public.care_autosave_draft(
  visit uuid, expected_version integer, expected_revision integer,
  subjective_text text, objective_text text, assessment_text text,
  plan_text text, transcript_text text, items jsonb
) returns table(revision integer, saved_at timestamptz)
language plpgsql security definer set search_path='' as $$
declare saved uuid;
begin
  perform public.care_assert_revision(visit, expected_revision);
  if not exists (
    select 1 from public.care_records r
    where r.visit_id=visit and r.version=expected_version
      and r.revision=expected_revision and r.status='draft'
  ) then
    raise check_violation using message='Autosave requires an existing draft';
  end if;
  saved := public.care_save_record_revision(
    visit, expected_version, expected_revision,
    subjective_text, objective_text, assessment_text, plan_text, transcript_text, items
  );
  return query select r.revision, clock_timestamp() from public.care_records r where r.id=saved;
end;
$$;

revoke all on function public.care_autosave_draft(uuid,integer,integer,text,text,text,text,text,jsonb) from public,anon;
grant execute on function public.care_autosave_draft(uuid,integer,integer,text,text,text,text,text,jsonb) to authenticated;
