begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(8);

insert into auth.users(id,email) values ('81000000-0000-4000-8000-000000000001','clinic-policy@example.test');
insert into organizations(id,name) values ('82000000-0000-4000-8000-000000000001','Clinic Policy Tenant'),
 ('82000000-0000-4000-8000-000000000002','Unrelated Clinic Tenant');
insert into organization_roles(id,organization_id,name) values
 ('83000000-0000-4000-8000-000000000001','82000000-0000-4000-8000-000000000001','CLINIC_ADMIN');
insert into organization_role_permissions(organization_id,role_id,permission_code) values
 ('82000000-0000-4000-8000-000000000001','83000000-0000-4000-8000-000000000001','organization.settings.manage'),
 ('82000000-0000-4000-8000-000000000001','83000000-0000-4000-8000-000000000001','organization.members.manage'),
 ('82000000-0000-4000-8000-000000000001','83000000-0000-4000-8000-000000000001','organization.roles.manage');
insert into organization_memberships(organization_id,user_id,role_id) values
 ('82000000-0000-4000-8000-000000000001','81000000-0000-4000-8000-000000000001','83000000-0000-4000-8000-000000000001');
insert into platform_plans(id,code,name,branch_limit,staff_limit) values
 ('84000000-0000-4000-8000-000000000001','clinic_test_cap','Clinic test',1,2);
insert into organization_subscriptions(organization_id,plan_id,state) values
 ('82000000-0000-4000-8000-000000000001','84000000-0000-4000-8000-000000000001','active');

set local role authenticated;
set local request.jwt.claim.sub = '81000000-0000-4000-8000-000000000001';
select ok(public.can_manage_clinic('82000000-0000-4000-8000-000000000001'), 'clinic admin has access');
select ok(public.save_clinic_branch('82000000-0000-4000-8000-000000000001',null,'Synthetic Branch','','','',true) is not null, 'admin creates branch');
select throws_ok($$select public.save_clinic_branch('82000000-0000-4000-8000-000000000001',null,'Over limit','','','',true)$$, '23514', 'The organization subscription does not allow another active branch', 'active branch limit enforced');
select ok(public.save_clinic_department('82000000-0000-4000-8000-000000000001',null,(select id from clinic_branches where name = 'Synthetic Branch'),'Synthetic Department',true) is not null, 'admin creates branch department');
select throws_ok($$select public.save_clinic_branch('82000000-0000-4000-8000-000000000002',null,'Foreign branch','','','',true)$$, '42501', 'Clinic administration access required', 'cross-tenant branch creation denied');
select throws_ok($$select public.set_clinic_workspace_enabled('82000000-0000-4000-8000-000000000001',false)$$, '42501', 'Verified platform operator required', 'clinic admin cannot change platform flag');
select is((select count(*) from clinic_admin_audit where organization_id = '82000000-0000-4000-8000-000000000001'), 2::bigint, 'clinic writes are audited');
reset role;
update organizations set clinic_workspace_enabled = false where id = '82000000-0000-4000-8000-000000000001';
set local role authenticated;
select is((select count(*) from clinic_branches),0::bigint,'disabled clinic cannot see branches');
select * from finish();
rollback;
