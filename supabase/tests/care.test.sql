begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(155);

insert into auth.users(id,email,email_confirmed_at) values
 ('c1000000-0000-4000-8000-000000000001','care-reception@example.test',now()),
 ('c1000000-0000-4000-8000-000000000002','care-doctor@example.test',now()),
 ('c1000000-0000-4000-8000-000000000003','care-patient@example.test',now()),
 ('c1000000-0000-4000-8000-000000000004','care-outsider@example.test',now()),
 ('c1000000-0000-4000-8000-000000000006','care-reviewer@example.test',now()),
 ('c1000000-0000-4000-8000-000000000007','care-replacement@example.test',now());
insert into organizations(id,name) values ('c2000000-0000-4000-8000-000000000001','Synthetic Care Test'),('c2000000-0000-4000-8000-000000000002','Other Care Test');
insert into clinic_branches(id,organization_id,name) values
 ('c3000000-0000-4000-8000-000000000001','c2000000-0000-4000-8000-000000000001','Synthetic Care Branch'),
 ('c3000000-0000-4000-8000-000000000002','c2000000-0000-4000-8000-000000000002','Other Care Branch');
insert into organization_roles(id,organization_id,name) values
 ('c4000000-0000-4000-8000-000000000001','c2000000-0000-4000-8000-000000000001','RECEPTIONIST'),
 ('c4000000-0000-4000-8000-000000000002','c2000000-0000-4000-8000-000000000001','DOCTOR');
insert into organization_memberships(organization_id,user_id,role_id,branch_id) values
 ('c2000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001','c4000000-0000-4000-8000-000000000001','c3000000-0000-4000-8000-000000000001'),
 ('c2000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000002','c4000000-0000-4000-8000-000000000002','c3000000-0000-4000-8000-000000000001');

insert into organization_memberships(organization_id,user_id,role_id,branch_id)
values ('c2000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000006','c4000000-0000-4000-8000-000000000002','c3000000-0000-4000-8000-000000000001');

insert into organization_memberships(organization_id,user_id,role_id,branch_id)
values ('c2000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000007','c4000000-0000-4000-8000-000000000002','c3000000-0000-4000-8000-000000000001');

set local role authenticated;
set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000001';
select lives_ok($$select care_register_patient('c2000000-0000-4000-8000-000000000001','c3000000-0000-4000-8000-000000000001',null,'Synthetic Patient','care-patient@example.test','','')$$,'receptionist registers patient');
select throws_ok($$select care_register_patient('c2000000-0000-4000-8000-000000000002','c3000000-0000-4000-8000-000000000002',null,'Other Patient','care-patient@example.test','','')$$,'42501',null,'receptionist cannot register across tenants');
select set_config('care_test.patient',(select id::text from care_patients where email='care-patient@example.test'),true) as patient \gset
select lives_ok($$select care_create_slot('c2000000-0000-4000-8000-000000000001','c3000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000002',now()+interval '1 hour',now()+interval '90 minutes')$$,'structured availability can be added');
select throws_ok($$select care_create_slot('c2000000-0000-4000-8000-000000000001','c3000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000002',now()+interval '1 hour',now()+interval '2 hours')$$,'23514','Availability overlaps or is in the past','overlapping availability denied');
select set_config('care_test.slot',(select id::text from care_slots where doctor_id='c1000000-0000-4000-8000-000000000002'),true) as slot \gset

set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000003';
select is((select count(*) from care_portal_locations()),1::bigint,'verified patient sees linked clinic');
select lives_ok($$select care_book_visit(current_setting('care_test.patient')::uuid,current_setting('care_test.slot')::uuid,null)$$,'own linked patient can book');
select throws_ok($$select care_book_visit(current_setting('care_test.patient')::uuid,current_setting('care_test.slot')::uuid,null)$$,'23505',null,'unique slot claim denies double booking');
select set_config('care_test.visit',(select id::text from care_appointments where patient_id=current_setting('care_test.patient')::uuid),true) as visit \gset
select throws_ok($$select care_save_interview(current_setting('care_test.visit')::uuid,1,0,'{"has_notes":"yes","needs_assistance":"yes"}',null)$$,'23514','Complete each visible interview question','interview refuses a hidden branch answer');
select lives_ok($$select care_save_interview(current_setting('care_test.visit')::uuid,1,0,'{"has_notes":"yes","notes_format":"written"}',null)$$,'patient saves deterministic branch');
select set_config('care_test.interview',(select id::text from care_interview_history(current_setting('care_test.visit')::uuid)),true) as interview_id \gset
select throws_ok($$select care_save_interview(current_setting('care_test.visit')::uuid,1,0,'{"has_notes":"yes","notes_format":"written"}',null)$$,'40001',null,'stale interview submissions cannot replace history');
select lives_ok($$select care_save_intake(current_setting('care_test.visit')::uuid,'Synthetic complaint','Synthetic symptom','One day',3,'None supplied','None supplied','Synthetic history',true)$$,'patient confirms intake');

set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000001';
select is((select count(*) from care_intake),0::bigint,'reception cannot read clinical intake');
select lives_ok($$select care_change_visit(current_setting('care_test.visit')::uuid,'waiting')$$,'reception checks in patient');

set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000002';
select is((select complaint from care_intake),'Synthetic complaint','assigned doctor sees intake');
select lives_ok($$select care_change_visit(current_setting('care_test.visit')::uuid,'in_consultation')$$,'assigned doctor starts encounter');
select lives_ok($$select care_save_transcript_segment(current_setting('care_test.visit')::uuid,1,0,'patient',0,'Synthetic नमस्कार',null)$$,'assigned clinician adds mixed-language segment');
select lives_ok($$select care_save_transcript_segment(current_setting('care_test.visit')::uuid,1,1,'patient',12,'ignored replacement','Synthetic सुधारणा')$$,'assigned clinician revises speaker timing and corrected text');
select is((select original_text from care_current_transcript_segments(current_setting('care_test.visit')::uuid)), 'Synthetic नमस्कार','segment revision preserves original text');
select throws_ok($$select care_save_transcript_segment(current_setting('care_test.visit')::uuid,1,1,'patient',12,'','stale correction')$$,'40001',null,'stale transcript edits cannot replace a newer revision');

select lives_ok($$select care_save_interview(current_setting('care_test.visit')::uuid,1,current_setting('care_test.interview')::bigint,'{"has_notes":"no","needs_assistance":"yes"}','Synthetic correction')$$,'assigned clinician can override with reason');
select throws_ok($$select care_record_vitals(current_setting('care_test.visit')::uuid,120,null,null,null,null,null)$$,'23514',null,'incomplete blood pressure is rejected');
select lives_ok($$select care_save_visit_history(current_setting('care_test.visit')::uuid,'family_history','unknown','','patient_report',null)$$,'doctor can record explicit unknown without fabricated details');
select set_config('care_test.history',(select id::text from care_visit_history_entries),true) as history_id \gset
select lives_ok($$select care_save_visit_history(current_setting('care_test.visit')::uuid,'family_history','documented','Synthetic correction','existing_record',current_setting('care_test.history')::uuid)$$,'correction appends and preserves original');
select throws_ok($$select care_save_visit_history(current_setting('care_test.visit')::uuid,'family_history','documented','Stale correction','existing_record',current_setting('care_test.history')::uuid)$$,'23514',null,'stale correction cannot supersede the same history entry twice');
select lives_ok($$select care_save_patient_registry(current_setting('care_test.visit')::uuid,'allergy','Synthetic allergen','reported','Synthetic reaction','unknown','patient_report',null)$$,'doctor records patient-reported allergy');
select set_config('care_test.registry',(select id::text from care_patient_registry_for_visit(current_setting('care_test.visit')::uuid)),true) as registry_id \gset
select lives_ok($$select care_save_patient_registry(current_setting('care_test.visit')::uuid,'allergy','Synthetic allergen','uncertain','Synthetic reconciliation',null,'clinician',current_setting('care_test.registry')::uuid)$$,'authorized reconciliation appends history');
select is((select count(*) from care_patient_registry_for_visit(current_setting('care_test.visit')::uuid) where superseded),1::bigint,'original entry stays visible as superseded');
select throws_ok($$select care_save_patient_registry(current_setting('care_test.visit')::uuid,'allergy','Synthetic allergen','reported','Stale change',null,'clinician',current_setting('care_test.registry')::uuid)$$,'23514',null,'stale reconciliation is rejected');
select throws_ok($$select care_save_patient_registry(current_setting('care_test.visit')::uuid,'medication','Synthetic medication','current','Fixture','mild','clinician',null)$$,'23514',null,'allergy severity cannot be applied to medication');
select lives_ok($$select care_record_vitals(current_setting('care_test.visit')::uuid,120,80,70,36.8,99,14)$$,'assigned doctor records vitals');
select is((select oxygen_percent::integer from care_visit_vitals),99,'assigned doctor sees persisted units');
select lives_ok($$select care_record_extended_vitals(current_setting('care_test.visit')::uuid,null,null,null,null,null,null,175,70,'clinician_measured',null)$$,'height and weight can be recorded without unrelated measurements');
select is((select bmi::text from care_visit_vitals where height_cm=175),'22.9','BMI uses measured height and weight');
select set_config('care_test.vitals',(select id::text from care_visit_vitals where height_cm=175),true) as vital_id \gset
select lives_ok($$select care_record_extended_vitals(current_setting('care_test.visit')::uuid,null,null,null,null,null,null,175,72,'patient_report',current_setting('care_test.vitals')::uuid)$$,'vitals correction preserves the prior measurement row');
select throws_ok($$select care_record_extended_vitals(current_setting('care_test.visit')::uuid,null,null,null,null,null,null,175,75,'patient_report',current_setting('care_test.vitals')::uuid)$$,'23514',null,'a superseded set cannot be corrected twice');

select lives_ok($$select care_set_consultation_language(current_setting('care_test.visit')::uuid,'mul')$$,'assigned clinician can record a mixed-language consultation');
select is((select language from care_consultation_language),'mul','consultation language persists');
select lives_ok($$select care_save_record_revision(current_setting('care_test.visit')::uuid,0,0,'Synthetic subjective','Synthetic objective','Synthetic assessment','Synthetic plan','Internal synthetic transcript','[]'::jsonb)$$,'doctor saves a manual SOAP draft');
select set_config('care_test.record',(select id::text from care_records),true) as record \gset
select lives_ok($$select care_save_record_revision(current_setting('care_test.visit')::uuid,1,(select revision from care_records),'Synthetic subjective','Synthetic objective','Synthetic assessment','Synthetic plan','Internal synthetic transcript',
  '[{"medication":"Synthetic A","generic_name":"Synthetic generic","strength":"Synthetic strength","strength_unit":"fixture unit","dose_unit":"fixture unit","duration_unit":"fixture duration","quantity":"12.5","quantity_unit":"fixture unit","route":"Synthetic route","dosage":"fixture","frequency":"fixture","duration":"fixture","instructions":""},{"medication":"Synthetic B","dosage":"fixture","frequency":"fixture","duration":"fixture","instructions":""}]'::jsonb)$$,'doctor saves multiple entries on a draft');
select is((select jsonb_array_length(medications) from care_records),2,'both medication rows are persisted');
select is((select medications->0->>'strength' from care_records),'Synthetic strength','medication strength persists');
select is((select medications->0->>'route' from care_records),'Synthetic route','medication route persists');
select is((select medications->0->>'quantity' from care_records),'12.5','structured quantity persists with legacy fields');
reset role;
update organizations set prescription_item_limit=1 where id='c2000000-0000-4000-8000-000000000001';
set local role authenticated;
select is(care_prescription_limit(current_setting('care_test.visit')::uuid),1,'assigned clinician can read configured prescription limit');
select lives_ok($$select care_autosave_draft(current_setting('care_test.visit')::uuid,1,(select revision from care_records),'Synthetic subjective','Synthetic objective','Synthetic assessment','Synthetic plan','Internal synthetic transcript',(select medications from care_records))$$,'previous draft retains existing medication count after a limit reduction');
select throws_ok($$select care_autosave_draft(current_setting('care_test.visit')::uuid,1,(select revision from care_records),'Synthetic subjective','Synthetic objective','Synthetic assessment','Synthetic plan','Internal synthetic transcript',(select medications from care_records)||'[{"medication":"Synthetic C","dosage":"fixture","frequency":"fixture","duration":"fixture"}]'::jsonb)$$,'23514','Prescription exceeds the clinic medication limit','autosave cannot expand an over-limit draft');
select throws_ok($$select care_save_record_revision(current_setting('care_test.visit')::uuid,1,(select revision from care_records),'','','','','','[{"medication":"Fixture","dosage":"1","frequency":"fixture","duration":"fixture","quantity":"1"}]')$$,'23514','Complete every medication entry','quantity without its unit is rejected');
select throws_ok($$select care_save_record_revision(current_setting('care_test.visit')::uuid,1,(select revision from care_records),'','','','','','[{"medication":"Fixture","dosage":"1","frequency":"fixture","duration":"fixture","quantity":"0.0","quantity_unit":"fixture"}]')$$,'23514','Complete every medication entry','zero quantity is rejected');


select throws_ok($$select care_save_record_revision(current_setting('care_test.visit')::uuid,1,0,'stale','','','','','[]')$$,'40001','The record has changed. Review the latest draft before saving.','stale save cannot overwrite a draft');
select throws_ok($$select care_save_record_revision(current_setting('care_test.visit')::uuid,1,(select revision from care_records),'','','','','','[{"medication":"TEST"},{"medication":"test"}]')$$,'23514','Duplicate medication entry','duplicate medication is denied');
select lives_ok($$select care_review_evidence(current_setting('care_test.record')::uuid,(select revision from care_records),'subjective','complaint','supported','Synthetic review')$$,'assigned clinician can verify against real intake');
select is((select source_text from care_evidence_reviews),'Synthetic complaint','review captures actual immutable source text');
select throws_ok($$select care_review_evidence(current_setting('care_test.record')::uuid,0,'subjective','complaint','supported','stale')$$,'40001','The record has changed. Review the latest draft before saving.','stale evidence review is denied');
select throws_ok($$select care_review_evidence(current_setting('care_test.record')::uuid,(select revision from care_records),'subjective','none','supported','missing')$$,'23514','Select available evidence for this review','supported review requires a source');
select lives_ok($$select care_autosave_draft(current_setting('care_test.visit')::uuid,1,(select revision from care_records),'Synthetic subjective','Synthetic objective','Synthetic assessment','Synthetic plan','Internal synthetic transcript',(select medications from care_records))$$,'assigned doctor can autosave latest draft');
select throws_ok($$select care_autosave_draft(current_setting('care_test.visit')::uuid,1,(select revision-1 from care_records),'','','','','','[]')$$,'40001','The record has changed. Review the latest draft before saving.','concurrent stale autosave fails');
select lives_ok($$select care_register_claim(current_setting('care_test.record')::uuid,(select revision from care_records),'subjective','Synthetic subjective')$$,'assigned clinician registers an exact clinical claim');
select set_config('care_test.claim',(select id::text from care_claims),true) as claim_id \gset
select throws_ok($$select care_advance_record_revision(current_setting('care_test.record')::uuid,(select revision from care_records),'in_review')$$,'23514','Resolve registered claims against the current draft before review','unreviewed claims block review');
select throws_ok($$select care_decide_claim(current_setting('care_test.claim')::uuid,(select revision from care_records),'supported','transcript',null,999,2,null,null,'')$$,'23514',null,'out-of-bounds transcript citation rejected');
select lives_ok($$select care_decide_claim(current_setting('care_test.claim')::uuid,(select revision from care_records),'supported','intake','complaint',null,null,null,null,'Synthetic verification')$$,'clinician cites original intake');
select is((select source_excerpt from care_claim_reviews),'Synthetic complaint','claim cites immutable intake text');
select lives_ok($$select care_decide_claim(current_setting('care_test.claim')::uuid,(select revision from care_records),'contradictory','intake','complaint',null,null,null,null,'Synthetic contradiction')$$,'clinician records contradiction without overwriting history');
select lives_ok($$select care_save_record_revision(current_setting('care_test.visit')::uuid,1,(select revision from care_records),'Revised synthetic statement','Synthetic objective','Synthetic assessment','Synthetic plan','Internal synthetic transcript',(select medications from care_records))$$,'clinician corrects a saved draft');
select throws_ok($$select care_advance_record_revision(current_setting('care_test.record')::uuid,(select revision from care_records),'in_review')$$,'23514','Resolve registered claims against the current draft before review','old decision cannot be carried forward after edit');
select lives_ok($$select care_decide_claim(current_setting('care_test.claim')::uuid,(select revision from care_records),'corrected','intake','complaint',null,null,null,'Revised synthetic statement','Synthetic correction')$$,'clinician records exact replacement with correction provenance');
reset role;
update organizations set clinical_cosign_required=true where id='c2000000-0000-4000-8000-000000000001';
insert into auth.sessions(id,user_id) values
 ('c6000000-0000-4000-8000-000000000006','c1000000-0000-4000-8000-000000000006'),
 ('c6000000-0000-4000-8000-000000000007','c1000000-0000-4000-8000-000000000007');
insert into storage.objects(bucket_id,name) values
 ('care-private',current_setting('care_test.visit')||'/patient/report/c5000000-0000-4000-8000-000000000001.pdf'),
 ('care-private',current_setting('care_test.visit')||'/patient/report/c5000000-0000-4000-8000-000000000002.pdf'),
 ('care-private',current_setting('care_test.visit')||'/audio/recording/c5000000-0000-4000-8000-000000000003.webm');
set local role authenticated;
select lives_ok($$select care_decide_claim(current_setting('care_test.claim')::uuid,(select revision from care_records),
 'corrected','document',current_setting('care_test.visit')||'/patient/report/c5000000-0000-4000-8000-000000000001.pdf',
 null,null,2,'Revised synthetic statement','Synthetic cited report')$$,'author cites the exact private report');
select lives_ok($$select care_register_claim(current_setting('care_test.record')::uuid,(select revision from care_records),'objective','Synthetic objective')$$,'author registers a claim for recording evidence');
select set_config('care_test.audio_claim',(select id::text from care_claims where section='objective'),true) as audio_claim \gset
select throws_ok($$select care_decide_claim(current_setting('care_test.audio_claim')::uuid,(select revision from care_records),'supported','segment','1:999',null,null,null,null,'')$$,'23514',null,'unknown segment version is rejected');
select lives_ok($$select care_decide_claim(current_setting('care_test.audio_claim')::uuid,(select revision from care_records),'supported','segment','1:1',null,null,null,null,'')$$,'author cites an exact historical segment version');
select lives_ok($$select care_decide_claim(current_setting('care_test.audio_claim')::uuid,(select revision from care_records),'supported','audio',current_setting('care_test.visit')||'/audio/recording/c5000000-0000-4000-8000-000000000003.webm',0,null,null,null,'')$$,'author cites a recording offset of zero');
select throws_ok($$select care_confirm_diagnosis(current_setting('care_test.record')::uuid,(select revision from care_records),'Z00.0','Synthetic examination','ICD-10','2025',current_setting('care_test.claim')::uuid,null,false)$$,'23514',null,'diagnosis coding requires clinician confirmation');
select lives_ok($$select care_confirm_diagnosis(current_setting('care_test.record')::uuid,(select revision from care_records),'Z00.0','Synthetic examination','ICD-10','2025',current_setting('care_test.claim')::uuid,null,true)$$,'doctor confirms a code linked to a claim');
select set_config('care_test.diagnosis',(select id::text from care_diagnosis_codes),true) as diagnosis \gset
select throws_ok($$select care_confirm_diagnosis(current_setting('care_test.record')::uuid,(select revision from care_records),'Z00.0','Synthetic duplicate','ICD-10','2025',current_setting('care_test.claim')::uuid,null,true)$$,'23514',null,'duplicate active diagnosis codes are rejected');
select lives_ok($$select care_confirm_diagnosis(current_setting('care_test.record')::uuid,(select revision from care_records),'Z00.1','Synthetic revised examination','ICD-10','2025',current_setting('care_test.claim')::uuid,current_setting('care_test.diagnosis')::uuid,true)$$,'doctor corrects a code without overwriting the original');
select is((select count(*) from care_diagnosis_codes),2::bigint,'coding correction preserves both audit entries');
select throws_ok($$select care_save_safety_review(current_setting('care_test.record')::uuid,(select revision from care_records),'allergy','needs_followup','Patient history','Synthetic manual check',null,null,false)$$,'23514',null,'manual safety review requires acknowledgement');
select throws_ok($$select care_save_safety_review(current_setting('care_test.record')::uuid,(select revision from care_records),'allergy','resolved','Patient history','Synthetic manual check',null,null,true)$$,'23514',null,'resolved review requires an explanation of the resolution');
select lives_ok($$select care_save_safety_review(current_setting('care_test.record')::uuid,(select revision from care_records),'allergy','resolved','Patient history','Synthetic manual check',current_setting('care_test.claim')::uuid,'Clinician verified synthetic history',true)$$,'assigned clinician records acknowledged safety review and linked claim');
select throws_ok($$select care_advance_record_revision(current_setting('care_test.record')::uuid,(select revision from care_records),'in_review')$$,'23514','Clinic requires an independent reviewer','required co-sign prevents self review');
select lives_ok($$select care_submit_cosign(current_setting('care_test.record')::uuid,(select revision from care_records),'c1000000-0000-4000-8000-000000000006')$$,'author submits to independent reviewer');
select throws_ok($$select care_save_transcript_segment(current_setting('care_test.visit')::uuid,1,2,'patient',12,'','late correction')$$,'23514',null,'pending review freezes transcript revisions');
select throws_ok($$select care_advance_record_revision(current_setting('care_test.record')::uuid,(select revision from care_records),'approved')$$,'42501','Independent approval required','author cannot approve their assigned co-sign');
set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000001';
select is((select count(*) from care_cosign_inbox()),0::bigint,'reception cannot see the review queue');
set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000006';
select is((select count(*) from care_cosign_inbox()),1::bigint,'assigned reviewer can see the saved review projection');
select is((select count(*) from care_records),0::bigint,'reviewer cannot access the underlying care record directly');
select is((select count(*) from care_safety_reviews),0::bigint,'reviewer cannot read the internal safety review table');
select is((select count(*) from care_diagnosis_codes),0::bigint,'reviewer cannot read internal coding history through the raw table');
select is((select count(*) from care_transcript_segments),0::bigint,'review assignment does not grant unrestricted access to private transcript segments');
select set_config('care_test.cosign_task',(select task_id::text from care_cosign_inbox()),true) as cosign_task \gset
select set_config('care_test.cosign_revision',(select revision::text from care_cosign_inbox()),true) as cosign_revision \gset
select ok(exists(select 1 from care_cosign_evidence(current_setting('care_test.cosign_task')::uuid) where source_excerpt='Synthetic complaint'),'assigned reviewer can read the exact intake citation');
select ok(exists(select 1 from care_cosign_evidence(current_setting('care_test.cosign_task')::uuid) where source_kind='segment' and source_reference='1:1' and source_excerpt='Synthetic नमस्कार'),'reviewer sees the original segment revision snapshot');
select ok(exists(select 1 from care_cosign_evidence(current_setting('care_test.cosign_task')::uuid) where source_kind='audio' and span_start=0 and source_reference like '%.webm'),'reviewer receives the cited audio timestamp');
select is((select page_number from care_cosign_cited_documents(current_setting('care_test.cosign_task')::uuid) where page_number is not null),2,'assigned reviewer sees the cited PDF page reference');
set local request.jwt.claims='{"session_id":"c6000000-0000-4000-8000-000000000006"}';
select is((select count(*) from storage.objects where bucket_id='care-private'),2::bigint,'reviewer storage policy exposes only cited objects');
select throws_ok($$select care_reassign_cosign(current_setting('care_test.record')::uuid,current_setting('care_test.cosign_revision')::integer,'c1000000-0000-4000-8000-000000000006','c1000000-0000-4000-8000-000000000007','Unauthorized attempt')$$,'42501',null,'reviewer cannot reassign the authors task');
set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000002';
select lives_ok($$select care_reassign_cosign(current_setting('care_test.record')::uuid,current_setting('care_test.cosign_revision')::integer,'c1000000-0000-4000-8000-000000000006','c1000000-0000-4000-8000-000000000007','Original clinician unavailable')$$,'author reassigns the exact submitted revision');
set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000006';
select is((select count(*) from care_cosign_evidence(current_setting('care_test.cosign_task')::uuid)),0::bigint,'displaced reviewer immediately loses evidence access');
select is((select count(*) from storage.objects where bucket_id='care-private'),0::bigint,'reassignment revokes previous reviewer storage access');
select throws_ok($$select care_decide_cosign(current_setting('care_test.cosign_task')::uuid,current_setting('care_test.cosign_revision')::integer,'approved','Stale reviewer')$$,'42501',null,'displaced reviewer cannot act');
set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000007';
select is((select count(*) from care_notifications where event='Independent clinical review assigned'),1::bigint,'new reviewer receives a minimal in-app notice');
select ok(exists(select 1 from care_cosign_evidence(current_setting('care_test.cosign_task')::uuid) where correction='Revised synthetic statement'),'replacement sees correction history for the assigned record');
set local request.jwt.claims='{"session_id":"c6000000-0000-4000-8000-000000000007"}';
select is((select count(*) from storage.objects where bucket_id='care-private'),2::bigint,'replacement reviewer can read exactly the cited objects');
select throws_ok($$select care_decide_cosign((select task_id from care_cosign_inbox()),1,'approved',null)$$,'42501',null,'reviewer cannot approve stale revision');
select lives_ok($$select care_decide_cosign((select task_id from care_cosign_inbox()),(select revision from care_cosign_inbox()),'changes_requested','Please review the synthetic correction')$$,'reviewer can request changes');
set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000002';
select lives_ok($$select care_decide_claim(current_setting('care_test.claim')::uuid,(select revision from care_records),'corrected','intake','complaint',null,null,null,'Revised synthetic statement','Verified after changes requested')$$,'author rechecks edited revision');
select lives_ok($$select care_decide_claim(current_setting('care_test.audio_claim')::uuid,(select revision from care_records),'supported','segment','1:2',null,null,null,null,'')$$,'author rechecks the objective claim against a corrected segment');
select lives_ok($$select care_submit_cosign(current_setting('care_test.record')::uuid,(select revision from care_records),'c1000000-0000-4000-8000-000000000006')$$,'author resubmits for independent review');
set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000006';
select lives_ok($$select care_decide_cosign((select task_id from care_cosign_inbox()),(select revision from care_cosign_inbox()),'approved','Synthetic reviewed')$$,'independent doctor co-signs the resubmitted version');
set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000002';
select lives_ok($$select care_advance_record_revision(current_setting('care_test.record')::uuid,(select revision from care_records),'released')$$,'assigned doctor releases approved note');
select throws_ok($$select care_autosave_draft(current_setting('care_test.visit')::uuid,1,(select revision from care_records),'','','','','','[]')$$,'23514','Autosave requires an existing draft','autosave cannot create amendments');
set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000003';
select throws_ok($$select care_autosave_draft(current_setting('care_test.visit')::uuid,1,1,'','','','','','[]')$$,'42501',null,'patient cannot autosave a clinician draft');
select ok(care_printable_release(current_setting('care_test.record')::uuid) is not null,'patient can print own release');
select is((select count(*) from care_interview_history(current_setting('care_test.visit')::uuid) where override_reason is not null),0::bigint,'patient history omits internal override reasons');
select is((select count(*) from care_patient_registry_for_visit(current_setting('care_test.visit')::uuid)),0::bigint,'patient cannot read internal medication and allergy registry');
select is((select count(*) from care_visit_history_entries),0::bigint,'patient cannot read internal structured medical history');
select is((select count(*) from care_transcript_segments),0::bigint,'patient cannot read private transcript segments or revisions');
select is((select count(*) from care_visit_vitals),0::bigint,'patient cannot read internal visit vitals');
select is((select count(*) from care_consultation_language),0::bigint,'patient cannot read internal language metadata');
select is((select count(*) from care_claim_reviews),0::bigint,'patient cannot read claim review history');
select is((select count(*) from care_evidence_reviews),0::bigint,'patient cannot read internal evidence history');
select ok(not (care_printable_release(current_setting('care_test.record')::uuid) ? 'transcript'),'print projection excludes internal transcript');
select is((select count(*) from care_released_records()),1::bigint,'linked patient sees the released note');
set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000004';
select is((select count(*) from care_released_records()),0::bigint,'unrelated account cannot see released notes');
select is((select count(*) from care_notifications),0::bigint,'unrelated user has no notifications');
select ok(not care_document_access(current_setting('care_test.visit')||'/patient/report/c5000000-0000-4000-8000-000000000001.pdf','read'),'unrelated user cannot read visit document');
set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000003';
select is((select count(*) from care_notifications where event='Medical record released'),1::bigint,'release notification appears once for patient');
select lives_ok($$select care_read_notification((select id from care_notifications where event='Medical record released'))$$,'patient can mark notification read');
select ok(not care_document_access(current_setting('care_test.visit')||'/audio/recording/c5000000-0000-4000-8000-000000000001.webm','read'),'patient cannot access internal recording');
set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000002';
select ok(not care_document_access(current_setting('care_test.visit')||'/audio/recording/c5000000-0000-4000-8000-000000000001.webm','insert'),'audio upload requires consent');
select lives_ok($$select care_confirm_audio_consent(current_setting('care_test.visit')::uuid)$$,'assigned doctor records audio consent');
set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000001';
select throws_ok($$select care_request_identity_transfer(current_setting('care_test.patient')::uuid,'care-outsider@example.test')$$,'42501',null,'reception cannot transfer patient identity');
select throws_ok($$select save_clinical_template('c2000000-0000-4000-8000-000000000001',null,'Unauthorized template','Synthetic guidance',true)$$,'42501','Clinic administration access required','unprivileged template writes denied');
select throws_ok($$select save_clinic_billing('c2000000-0000-4000-8000-000000000001',null,'Synthetic invoice',20,'INR','open')$$,'42501','Clinic administration access required','reception cannot create billing records');
select is((select count(*) from platform_user_directory('',0)),0::bigint,'non-operator has no user directory');
set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000003';
select is((select jsonb_array_length(value->'medications') from care_released_record_items() value),2,'patient sees both entries in the release');
select lives_ok($$select care_request_identity_transfer(current_setting('care_test.patient')::uuid,'care-outsider@example.test')$$,'patient requests transfer to new verified account');
set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000004';
select lives_ok($$select care_finish_identity_transfer(current_setting('care_test.patient')::uuid,true)$$,'verified recipient accepts transfer');
set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000003';
select is((select count(*) from care_released_record_items()),0::bigint,'old owner loses release access immediately');
reset role;
insert into auth.users(id,email,email_confirmed_at) values('c1000000-0000-4000-8000-000000000005','care-admin@example.test',now());
insert into organization_roles(id,organization_id,name) values('c4000000-0000-4000-8000-000000000005','c2000000-0000-4000-8000-000000000001','CLINIC_ADMIN');
insert into organization_role_permissions(organization_id,role_id,permission_code)
values('c2000000-0000-4000-8000-000000000001','c4000000-0000-4000-8000-000000000005','organization.settings.manage');
insert into organization_memberships(organization_id,user_id,role_id)
values('c2000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000005','c4000000-0000-4000-8000-000000000005');
set local role authenticated;
set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000005';
select lives_ok($$select care_set_cosign_policy('c2000000-0000-4000-8000-000000000001',false)$$,'clinic admin can update and audit co-sign policy');
select lives_ok($$select care_set_prescription_limit('c2000000-0000-4000-8000-000000000001',3)$$,'clinic admin sets prescription limit');
select throws_ok($$select care_set_prescription_limit('c2000000-0000-4000-8000-000000000001',6)$$,'23514',null,'out-of-range prescription policy is rejected');
select throws_ok($$select care_set_prescription_limit('c2000000-0000-4000-8000-000000000002',2)$$,'42501','Clinic administration access required','clinic admin cannot change another tenant prescription limit');
select lives_ok($$select save_clinical_template('c2000000-0000-4000-8000-000000000001',null,'Synthetic follow-up','Record synthetic history.',true)$$,'clinic admin creates template');
select lives_ok($$select save_clinic_billing('c2000000-0000-4000-8000-000000000001',null,'Synthetic ledger reference',1200,'INR','open')$$,'clinic admin creates manual ledger entry');
select lives_ok($$select save_clinic_billing('c2000000-0000-4000-8000-000000000001',(select id from clinic_billing_records where reference='Synthetic ledger reference'),'Synthetic ledger reference',1200,'INR','settled')$$,'clinic admin settles the entry');
select throws_ok($$select save_clinic_billing('c2000000-0000-4000-8000-000000000001',(select id from clinic_billing_records where reference='Synthetic ledger reference'),'Synthetic ledger reference',1000,'INR','open')$$,'42501',null,'settled billing is immutable');
set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000002';
select is((select count(*) from clinical_templates where name='Synthetic follow-up'),1::bigint,'same-tenant doctor can see active template');
select is((select count(*) from clinic_billing_records),0::bigint,'doctor cannot read clinic ledger');
set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000005';
select lives_ok($$select save_clinic_closure('c2000000-0000-4000-8000-000000000001','c3000000-0000-4000-8000-000000000001',
  (select starts_at::date from care_slots where id=current_setting('care_test.slot')::uuid),'Synthetic closure')$$,'clinic admin can close a branch');
select throws_ok($$select save_clinic_closure('c2000000-0000-4000-8000-000000000002','c3000000-0000-4000-8000-000000000002',current_date,'Cross tenant')$$,'42501','Clinic administration access required','cross-tenant closures denied');
select throws_ok($$select clinic_date_report('c2000000-0000-4000-8000-000000000002',current_date,current_date)$$,'42501',null,'cross-tenant reports denied');
select lives_ok($$select save_clinic_billing_detail('c2000000-0000-4000-8000-000000000001',null,'Open synthetic bill',500,'INR','open','Synthetic service')$$,'clinic admin records ledger description');
select is((select amount_minor from clinic_outstanding_balances('c2000000-0000-4000-8000-000000000001') where currency='INR'),500::bigint,'balance excludes settled entries');
set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000004';
select throws_ok($$select care_book_visit(current_setting('care_test.patient')::uuid,current_setting('care_test.slot')::uuid,null)$$,
 '23514','The branch is closed for this appointment','closed branch cannot accept new bookings');
set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000001';
select is((select count(*) from care_calendar_closure_days('c2000000-0000-4000-8000-000000000001','c3000000-0000-4000-8000-000000000001',current_date-1,current_date+28)),1::bigint,'reception sees scoped closure dates');
set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000004';
select is((select count(*) from care_calendar_closure_days('c2000000-0000-4000-8000-000000000001','c3000000-0000-4000-8000-000000000001',current_date-1,current_date+28)),0::bigint,'patient cannot access reception calendar closures');
select * from finish();
rollback;
