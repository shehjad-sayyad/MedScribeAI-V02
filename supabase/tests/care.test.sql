begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(26);

insert into auth.users(id,email,email_confirmed_at) values
 ('c1000000-0000-4000-8000-000000000001','care-reception@example.test',now()),
 ('c1000000-0000-4000-8000-000000000002','care-doctor@example.test',now()),
 ('c1000000-0000-4000-8000-000000000003','care-patient@example.test',now()),
 ('c1000000-0000-4000-8000-000000000004','care-outsider@example.test',now());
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
select lives_ok($$select care_save_intake(current_setting('care_test.visit')::uuid,'Synthetic complaint','Synthetic symptom','One day',3,'None supplied','None supplied','Synthetic history',true)$$,'patient confirms intake');

set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000001';
select is((select count(*) from care_intake),0::bigint,'reception cannot read clinical intake');
select lives_ok($$select care_change_visit(current_setting('care_test.visit')::uuid,'waiting')$$,'reception checks in patient');

set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000002';
select is((select complaint from care_intake),'Synthetic complaint','assigned doctor sees intake');
select lives_ok($$select care_change_visit(current_setting('care_test.visit')::uuid,'in_consultation')$$,'assigned doctor starts encounter');
select lives_ok($$select care_save_record(current_setting('care_test.visit')::uuid,0,'Synthetic subjective','Synthetic objective','Synthetic assessment','Synthetic plan','Internal synthetic transcript','','','','','')$$,'doctor saves a manual SOAP draft');
select set_config('care_test.record',(select id::text from care_records),true) as record \gset
select lives_ok($$select care_advance_record(current_setting('care_test.record')::uuid,'in_review')$$,'doctor submits the note for review');
set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000001';
select throws_ok($$select care_advance_record(current_setting('care_test.record')::uuid,'approved')$$,'42501',null,'reception cannot approve clinical records');
set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000002';
select lives_ok($$select care_advance_record(current_setting('care_test.record')::uuid,'approved')$$,'assigned doctor approves');
select lives_ok($$select care_advance_record(current_setting('care_test.record')::uuid,'released')$$,'assigned doctor releases approved note');
set local request.jwt.claim.sub='c1000000-0000-4000-8000-000000000003';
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
select * from finish();
rollback;
