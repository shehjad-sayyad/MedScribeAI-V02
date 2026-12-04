alter table public.care_records add column revision integer not null default 1 check(revision>0);

create function public.care_bump_revision()
returns trigger language plpgsql set search_path='' as $$
begin
  new.revision := old.revision + 1;
  return new;
end;
$$;
revoke execute on function public.care_bump_revision() from public,anon,authenticated;
create trigger care_record_revision before update on public.care_records
  for each row execute function public.care_bump_revision();

create function public.care_assert_revision(visit uuid, expected_revision integer)
returns void language plpgsql security definer set search_path='' as $$
declare current_revision integer;
begin
  if not public.care_is_visit_doctor(visit) then raise insufficient_privilege; end if;
  perform 1 from public.care_appointments where id=visit for update;
  select revision into current_revision from public.care_records where visit_id=visit order by version desc limit 1;
  if coalesce(current_revision,0) is distinct from expected_revision then
    raise serialization_failure using message='The record has changed. Review the latest draft before saving.';
  end if;
end;
$$;
revoke execute on function public.care_assert_revision(uuid,integer) from public,anon,authenticated;

create function public.care_save_record_revision(visit uuid, expected_version integer, expected_revision integer,
  subjective_text text, objective_text text, assessment_text text, plan_text text, transcript_text text, items jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
begin
  perform public.care_assert_revision(visit,expected_revision);
  if jsonb_typeof(items)='array' and exists(
    select 1 from jsonb_array_elements(items) item group by lower(trim(item->>'medication')) having count(*)>1
  ) then raise check_violation using message='Duplicate medication entry'; end if;
  return public.care_save_record_items(visit,expected_version,subjective_text,objective_text,assessment_text,plan_text,transcript_text,items);
end;
$$;

create function public.care_advance_record_revision(record_id uuid, expected_revision integer, next_status text)
returns void language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
  select visit_id into target from public.care_records where id=record_id;
  perform public.care_assert_revision(target,expected_revision);
  perform public.care_advance_record(record_id,next_status);
end;
$$;

revoke execute on function public.care_save_record(uuid,integer,text,text,text,text,text,text,text,text,text,text),
  public.care_save_record_items(uuid,integer,text,text,text,text,text,jsonb),public.care_advance_record(uuid,text)
  from public,anon,authenticated;
revoke execute on function public.care_save_record_revision(uuid,integer,integer,text,text,text,text,text,jsonb),
 public.care_advance_record_revision(uuid,integer,text) from public,anon;
grant execute on function public.care_save_record_revision(uuid,integer,integer,text,text,text,text,text,jsonb),
 public.care_advance_record_revision(uuid,integer,text) to authenticated;

create function public.care_printable_release(record_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select to_jsonb(r) - array['transcript','author_id','reviewer_id','approver_id','updated_at','revision']
  from public.care_records r where r.id=record_id and r.status='released' and public.care_owns_visit(r.visit_id)
$$;
revoke execute on function public.care_printable_release(uuid) from public,anon;
grant execute on function public.care_printable_release(uuid) to authenticated;
