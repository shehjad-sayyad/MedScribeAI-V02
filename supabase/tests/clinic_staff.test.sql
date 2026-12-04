begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(23);

insert into auth.users(id,email,email_confirmed_at) values
 ('91000000-0000-4000-8000-000000000001','clinic-admin-test@example.test',now()),
 ('91000000-0000-4000-8000-000000000002','clinic-doctor-test@example.test',now()),
 ('91000000-0000-4000-8000-000000000003','clinic-reception-test@example.test',now());
insert into organizations(id,name) values ('92000000-0000-4000-8000-000000000001','Staff Policy Tenant');
insert into organization_roles(id,organization_id,name) values ('93000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001','CLINIC_ADMIN');
insert into organization_role_permissions(organization_id,role_id,permission_code)
select '92000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000001', code from permissions
where code in ('organization.settings.manage','organization.members.manage','organization.roles.manage','analytics.read');
insert into organization_memberships(organization_id,user_id,role_id) values
 ('92000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000001');
insert into clinic_branches(id,organization_id,name) values ('94000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001','Staff policy branch');

set local role authenticated;
set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000001';
select is((select count(*) from organization_roles where organization_id='92000000-0000-4000-8000-000000000001' and protected),4::bigint,'protected roles initialized');
select ok(public.save_clinic_role('92000000-0000-4000-8000-000000000001',null,'Reporting Assistant',array['analytics.read']) is not null,'authorized grant can be delegated');
select throws_ok($$select public.save_clinic_role('92000000-0000-4000-8000-000000000001',null,'Escalation',array['clinical_notes.approve'])$$,'42501','This role or permission cannot be delegated','cannot delegate clinical approval');
select throws_ok($$select public.save_clinic_role('92000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000001','Altered',array[]::text[])$$,'42501','Role cannot be edited','protected role cannot be edited');
select ok(public.invite_clinic_staff('92000000-0000-4000-8000-000000000001','clinic-doctor-test@example.test',(select id from organization_roles where organization_id='92000000-0000-4000-8000-000000000001' and name='DOCTOR'),'94000000-0000-4000-8000-000000000001') is not null,'doctor invitation created');
select throws_ok($$select public.invite_clinic_staff('92000000-0000-4000-8000-000000000001','clinic-doctor-test@example.test',(select id from organization_roles where organization_id='92000000-0000-4000-8000-000000000001' and name='DOCTOR'),null)$$,'23505',null,'duplicate pending invitation denied');
select set_config('clinic_test.doctor_invite',(select id::text from clinic_invitations where email='clinic-doctor-test@example.test'),true) is not null as doctor_invite_set \gset
select ok(public.invite_clinic_staff('92000000-0000-4000-8000-000000000001','clinic-reception-test@example.test',(select id from organization_roles where organization_id='92000000-0000-4000-8000-000000000001' and name='RECEPTIONIST'),null) is not null,'receptionist invitation created');
select set_config('clinic_test.reception_invite',(select id::text from clinic_invitations where email='clinic-reception-test@example.test'),true) is not null as reception_invite_set \gset
set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000003';
select throws_ok($$select public.accept_clinic_invitation(current_setting('clinic_test.doctor_invite')::uuid)$$,'42501',null,'wrong verified email cannot accept');
set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000002';
select is((select role_name from public.my_clinic_invitations()),'DOCTOR','matching verified email sees invitation');
select lives_ok($$select public.accept_clinic_invitation(current_setting('clinic_test.doctor_invite')::uuid)$$,'doctor accepts invitation');
select is((select branch_id::text from organization_memberships),'94000000-0000-4000-8000-000000000001','membership preserves branch scope');
select ok(not public.can_manage_clinic('92000000-0000-4000-8000-000000000001'),'doctor cannot enter admin workspace');
set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000001';
select lives_ok($$select public.revoke_clinic_invitation('92000000-0000-4000-8000-000000000001',current_setting('clinic_test.reception_invite')::uuid)$$,'admin revokes pending invitation');
set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000003';
select throws_ok($$select public.accept_clinic_invitation(current_setting('clinic_test.reception_invite')::uuid)$$,'42501','Invitation unavailable','revoked invitation cannot be accepted');
select is((select count(*) from clinic_admin_audit),0::bigint,'non-admin cannot read administrative audit');
reset role;
insert into clinic_invitations(id,organization_id,email,role_id,expires_at) values
 ('95000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001','clinic-reception-test@example.test',
 (select id from organization_roles where organization_id='92000000-0000-4000-8000-000000000001' and name='RECEPTIONIST'),now()-interval '1 hour');
insert into clinic_branches(id,organization_id,name) values ('94000000-0000-4000-8000-000000000002','92000000-0000-4000-8000-000000000001','Sibling branch');
insert into organization_role_permissions(organization_id,role_id,permission_code)
select organization_id,id,'analytics.read' from organization_roles where organization_id='92000000-0000-4000-8000-000000000001' and name='DOCTOR';
set local role authenticated;
select throws_ok($$select public.accept_clinic_invitation('95000000-0000-4000-8000-000000000001')$$,'42501','Invitation unavailable','expired invitation cannot be accepted');
select is((select count(*) from public.my_clinic_invitations()),0::bigint,'expired invitation is hidden from recipient');
set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000001';
select is((select status from public.clinic_invitation_directory('92000000-0000-4000-8000-000000000001') where id='95000000-0000-4000-8000-000000000001'),'expired','expired state is visible to clinic administrator');
set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000002';
select ok(public.has_clinic_branch_permission('92000000-0000-4000-8000-000000000001','94000000-0000-4000-8000-000000000001','analytics.read'),'assigned active branch permits delegated permission');
select ok(not public.has_clinic_branch_permission('92000000-0000-4000-8000-000000000001','94000000-0000-4000-8000-000000000002','analytics.read'),'other branch rejects delegated permission');
select ok(not public.has_organization_permission('92000000-0000-4000-8000-000000000001','analytics.read'),'branch membership has no organization-wide grant');
reset role;
insert into platform_plans(id,code,name,branch_limit,staff_limit) values
 ('96000000-0000-4000-8000-000000000001','clinic_staff_test','Synthetic staff cap',2,2);
insert into organization_subscriptions(organization_id,plan_id,state) values
 ('92000000-0000-4000-8000-000000000001','96000000-0000-4000-8000-000000000001','active');
update clinic_invitations set expires_at=now()+interval '1 day' where id='95000000-0000-4000-8000-000000000001';
set local role authenticated;
set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000003';
select throws_ok($$select public.accept_clinic_invitation('95000000-0000-4000-8000-000000000001')$$,'23514','The organization subscription limits active team members','active staff limit enforced on acceptance');
set local request.jwt.claim.sub = '91000000-0000-4000-8000-000000000001';
select lives_ok($$select public.save_clinic_staff('92000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000002',
 (select id from organization_roles where organization_id='92000000-0000-4000-8000-000000000001' and name='DOCTOR'),
 '94000000-0000-4000-8000-000000000001',null,'Synthetic Doctor','General Practice','Monday',false)$$,'authorized admin can suspend staff');
select * from finish();
rollback;
