alter table public.care_records add column medications jsonb not null default '[]'::jsonb
  check (jsonb_typeof(medications) = 'array');
update public.care_records set medications=jsonb_build_array(jsonb_build_object(
  'medication',medication,'dosage',dosage,'frequency',frequency,'duration',duration,'instructions',instructions))
where medication <> '';

alter function public.care_save_record(uuid,integer,text,text,text,text,text,text,text,text,text,text)
  rename to care_save_record_legacy;
revoke execute on function public.care_save_record_legacy(uuid,integer,text,text,text,text,text,text,text,text,text,text)
  from public,anon,authenticated;

create function public.care_save_record_items(visit uuid, expected_version integer, subjective_text text, objective_text text,
  assessment_text text, plan_text text, transcript_text text, items jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare item jsonb; first_item jsonb; saved uuid;
begin
  if not public.care_is_visit_doctor(visit) then raise insufficient_privilege; end if;
  if items is null or jsonb_typeof(items)<>'array' then raise check_violation; end if;
  if jsonb_array_length(items)>5 then raise check_violation; end if;
  for item in select value from jsonb_array_elements(items) loop
    if jsonb_typeof(item)<>'object'
      or coalesce(char_length(trim(item->>'medication')),0) not between 1 and 200
      or coalesce(char_length(trim(item->>'dosage')),0) not between 1 and 120
      or coalesce(char_length(trim(item->>'frequency')),0) not between 1 and 120
      or coalesce(char_length(trim(item->>'duration')),0) not between 1 and 120
      or coalesce(char_length(item->>'instructions'),0)>1000
      or item - array['medication','dosage','frequency','duration','instructions'] <> '{}'::jsonb
      or exists(select 1 from jsonb_each(item) e where jsonb_typeof(e.value)<>'string')
    then raise check_violation using message='Complete every medication entry'; end if;
  end loop;
  first_item := items->0;
  saved := public.care_save_record_legacy(visit,expected_version,subjective_text,objective_text,assessment_text,plan_text,transcript_text,
    coalesce(first_item->>'medication',''),coalesce(first_item->>'dosage',''),coalesce(first_item->>'frequency',''),
    coalesce(first_item->>'duration',''),coalesce(first_item->>'instructions',''));
  update public.care_records set medications=items where id=saved;
  return saved;
end;
$$;

create function public.care_save_record(visit uuid, expected_version integer, subjective_text text, objective_text text, assessment_text text,
  plan_text text, transcript_text text, medication_text text, dosage_text text, frequency_text text, duration_text text, instructions_text text)
returns uuid language sql security definer set search_path='' as $$
  select public.care_save_record_items(visit,expected_version,subjective_text,objective_text,assessment_text,plan_text,transcript_text,
    case when medication_text='' then '[]'::jsonb else jsonb_build_array(jsonb_build_object('medication',medication_text,
      'dosage',dosage_text,'frequency',frequency_text,'duration',duration_text,'instructions',instructions_text)) end)
$$;

create function public.care_released_record_items()
returns setof jsonb language sql stable security definer set search_path='' as $$
  select to_jsonb(r) || jsonb_build_object('medications', c.medications)
  from public.care_released_records() r join public.care_records c on c.id=r.id
$$;

revoke execute on function public.care_save_record_items(uuid,integer,text,text,text,text,text,jsonb),
  public.care_save_record(uuid,integer,text,text,text,text,text,text,text,text,text,text),public.care_released_record_items() from public,anon;
grant execute on function public.care_save_record_items(uuid,integer,text,text,text,text,text,jsonb),
  public.care_save_record(uuid,integer,text,text,text,text,text,text,text,text,text,text),public.care_released_record_items() to authenticated;
