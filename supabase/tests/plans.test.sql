begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(11);

insert into auth.users (id, email) values ('60000000-0000-4000-8000-000000000001', 'synthetic-plan-operator@example.test');
insert into public.platform_operators (user_id) values ('60000000-0000-4000-8000-000000000001');
insert into public.organizations (id, name) values ('60000000-0000-4000-8000-000000000002', 'Synthetic Plan Organization');

set local role authenticated;
set local request.jwt.claim.sub = '60000000-0000-4000-8000-000000000001';
set local request.jwt.claims = '{"aal":"aal1","sub":"60000000-0000-4000-8000-000000000001"}';
select throws_ok($$ select public.save_platform_plan('academic_test', 'Academic', 2, 20, true) $$,
  '42501', 'Verified platform operator required', 'MFA is required to change plans');

set local request.jwt.claims = '{"aal":"aal2","sub":"60000000-0000-4000-8000-000000000001"}';
select ok(public.save_platform_plan('academic_test', 'Academic', 2, 20, true) is not null, 'operator can create plan');
select ok(public.save_platform_plan('academic_test', 'Academic', 3, 20, true) is not null, 'operator can update plan');
select is((select branch_limit from public.platform_plans where code = 'academic_test'), 3, 'updated plan limits persisted');
select ok(not public.assign_manual_subscription('60000000-0000-4000-8000-000000000002',
  (select id from public.platform_plans where code = 'academic_test'), 'trial', current_date - 1), 'past trial end is rejected');
select ok(public.assign_manual_subscription('60000000-0000-4000-8000-000000000002',
  (select id from public.platform_plans where code = 'academic_test'), 'trial', current_date + 7), 'manual trial is accepted');
select is((select state from public.organization_subscriptions where organization_id = '60000000-0000-4000-8000-000000000002'), 'trial', 'trial persisted');
select ok(public.assign_manual_subscription('60000000-0000-4000-8000-000000000002',
  (select id from public.platform_plans where code = 'academic_test'), 'ended', null), 'operator can replace current assignment');
select is((select count(*) from public.platform_plan_audit where actor_id = '60000000-0000-4000-8000-000000000001'), 4::bigint, 'only successful changes are audited');

set local request.jwt.claims = '{"aal":"aal1","sub":"60000000-0000-4000-8000-000000000001"}';
select is((select count(*) from public.organization_subscriptions), 0::bigint, 'unverified session cannot see subscriptions');
select is((select count(*) from public.platform_plan_audit), 0::bigint, 'unverified session cannot see plan audit');

select * from finish();
rollback;
