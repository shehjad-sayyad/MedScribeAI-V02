begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(22);

insert into auth.users (id, email, raw_user_meta_data) values
  ('40000000-0000-4000-8000-000000000001', 'synthetic-operator@example.test', '{}'),
  ('40000000-0000-4000-8000-000000000002', 'synthetic-applicant@example.test', '{"role":"PLATFORM_SUPER_ADMIN"}');
insert into public.platform_operators (user_id) values ('40000000-0000-4000-8000-000000000001');
insert into public.organization_requests (id, requester_id, organization_name) values
  ('50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002', 'Synthetic Approved Clinic'),
  ('50000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000001', 'Synthetic Declined Clinic');

select ok(not has_function_privilege('anon', 'public.review_organization_request(uuid,boolean)', 'execute'), 'anonymous users cannot call review');
select ok(not has_function_privilege('anon', 'public.my_organization_memberships()', 'execute'), 'anonymous users cannot call membership RPC');

set local role authenticated;
set local request.jwt.claim.sub = '40000000-0000-4000-8000-000000000002';
set local request.jwt.claims = '{"aal":"aal2","sub":"40000000-0000-4000-8000-000000000002"}';
select ok(not public.is_platform_operator(), 'public role metadata does not grant operator access');
select throws_ok($$ select public.review_organization_request('50000000-0000-4000-8000-000000000001', true) $$,
  '42501', 'Verified platform operator required', 'MFA without platform membership cannot review');
select throws_ok($$ insert into public.platform_operators (user_id) values ('40000000-0000-4000-8000-000000000002') $$,
  '42501', null, 'browser roles cannot grant platform membership');

set local request.jwt.claim.sub = '40000000-0000-4000-8000-000000000001';
set local request.jwt.claims = '{"aal":"aal1","sub":"40000000-0000-4000-8000-000000000001"}';
select ok(public.is_platform_operator(), 'trusted platform assignment recognized');
select ok(not public.can_review_organization_requests(), 'operator must verify MFA');
select is((select count(*) from public.organization_requests where id = '50000000-0000-4000-8000-000000000001'), 0::bigint, 'operator without MFA cannot see other requests');
select throws_ok($$ select public.review_organization_request('50000000-0000-4000-8000-000000000001', true) $$,
  '42501', 'Verified platform operator required', 'operator without MFA cannot approve');

set local request.jwt.claims = '{"aal":"aal2","sub":"40000000-0000-4000-8000-000000000001"}';
select ok(public.review_organization_request('50000000-0000-4000-8000-000000000001', true), 'verified operator can approve');
select ok(not public.review_organization_request('50000000-0000-4000-8000-000000000001', true), 'repeating approval does not create a duplicate organization');
select ok(public.review_organization_request('50000000-0000-4000-8000-000000000002', false), 'verified operator can decline');
select ok(public.set_platform_organization_status(
  (select id from public.organizations where name = 'Synthetic Approved Clinic'), 'suspended'), 'operator can suspend an organization');
select ok(not public.set_platform_organization_status(
  (select id from public.organizations where name = 'Synthetic Approved Clinic'), 'suspended'), 'repeating suspension does not write another status event');

set local request.jwt.claim.sub = '40000000-0000-4000-8000-000000000002';
set local request.jwt.claims = '{"aal":"aal2","sub":"40000000-0000-4000-8000-000000000002"}';
select is((select count(*) from public.my_organization_memberships()), 0::bigint, 'suspension revokes member access');
select is((select count(*) from public.platform_organization_status_audit), 0::bigint, 'clinic members cannot read platform audit');
select throws_ok($$ select public.set_platform_organization_status(null, 'active') $$,
  '42501', 'Verified platform operator required', 'requester cannot reactivate their organization');

set local request.jwt.claim.sub = '40000000-0000-4000-8000-000000000001';
set local request.jwt.claims = '{"aal":"aal2","sub":"40000000-0000-4000-8000-000000000001"}';
select ok(public.set_platform_organization_status(
  (select id from public.organizations where name = 'Synthetic Approved Clinic'), 'active'), 'operator can reactivate an organization');
select is((select count(*) from public.platform_organization_status_audit where actor_id = '40000000-0000-4000-8000-000000000001'), 2::bigint, 'verified operator sees both status audit events');
reset role;
select is((select count(*) from public.platform_onboarding_audit where actor_id = '40000000-0000-4000-8000-000000000001'), 2::bigint, 'each state change writes an audit row');
select is((select count(*) from public.organizations where name in ('Synthetic Approved Clinic', 'Synthetic Declined Clinic')), 1::bigint, 'only approved requests create organizations');
select results_eq($$
  select r.name from public.organization_memberships m
  join public.organization_roles r on m.role_id = r.id
  where m.user_id = '40000000-0000-4000-8000-000000000002'
$$, $$ values ('CLINIC_ADMIN'::text) $$, 'approval creates a clinic administrator in the new organization');

select * from finish();
rollback;
