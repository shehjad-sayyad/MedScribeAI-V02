create or replace function public.care_save_record_items(visit uuid, expected_version integer, subjective_text text, objective_text text,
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
      or coalesce(char_length(item->>'strength'),0)>120
      or coalesce(char_length(item->>'route'),0)>120
      or coalesce(char_length(item->>'generic_name'),0)>200
      or coalesce(char_length(item->>'strength_unit'),0)>40
      or coalesce(char_length(item->>'dose_unit'),0)>40
      or coalesce(char_length(item->>'duration_unit'),0)>40
      or coalesce(char_length(item->>'quantity_unit'),0)>40
      or (coalesce(trim(item->>'quantity'),'')='' and coalesce(trim(item->>'quantity_unit'),'')<>'')
      or (coalesce(trim(item->>'quantity'),'')<>'' and (
        item->>'quantity' !~ '^[0-9]{1,8}([.][0-9]{1,3})?$'
        or item->>'quantity' !~ '[1-9]'
        or coalesce(trim(item->>'quantity_unit'),'')=''
      ))
      or item - array['medication','dosage','frequency','duration','instructions','strength','route',
        'generic_name','strength_unit','dose_unit','duration_unit','quantity','quantity_unit'] <> '{}'::jsonb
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
