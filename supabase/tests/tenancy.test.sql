begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(14);

insert into auth.users (id, email, raw_user_meta_data) values
  ('10000000-0000-4000-8000-000000000001', 'synthetic-alpha@example.test', '{"role":"PLATFORM_SUPER_ADMIN"}'),
  ('10000000-0000-4000-8000-000000000002', 'synthetic-beta@example.test', '{}');

insert into public.organizations (id, name) values
  ('20000000-0000-4000-8000-000000000001', 'Synthetic Alpha'),
  ('20000000-0000-4000-8000-000000000002', 'Synthetic Beta'),
  ('20000000-0000-4000-8000-000000000003', 'Synthetic Suspended');
update public.organizations set status = 'suspended' where name = 'Synthetic Suspended';
insert into public.organization_roles (id, organization_id, name) values
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Synthetic Scheduler'),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', 'Synthetic Scheduler'),
  ('30000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000003', 'Synthetic Scheduler');
insert into public.organization_memberships (organization_id, role_id, user_id) values
  ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002'),
  ('20000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001');
insert into public.permissions (code) values ('appointments.read') on conflict do nothing;
insert into public.organization_role_permissions (organization_id, role_id, permission_code) values
  ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'appointments.read'),
  ('20000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000003', 'appointments.read');

select throws_ok(
  $$ insert into public.organization_memberships (organization_id, role_id, user_id) values
  ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002') $$,
  '23503', null, 'a foreign-tenant role cannot be assigned'
);

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';

select results_eq($$ select name from public.organizations $$, $$ values ('Synthetic Alpha'::text) $$, 'organization RLS restricts tenant and excludes suspended organizations');
select results_eq($$ select organization_name from public.my_organization_memberships() $$, $$ values ('Synthetic Alpha'::text) $$, 'membership RPC returns only active memberships in active organizations');
select is((select count(*) from public.profiles), 1::bigint, 'only the account owner can select their profile');
select ok(public.has_organization_permission('20000000-0000-4000-8000-000000000001', 'appointments.read'), 'granted permission succeeds');
select ok(not public.has_organization_permission('20000000-0000-4000-8000-000000000002', 'appointments.read'), 'same role name does not grant cross-tenant access');
select ok(not public.has_organization_permission('20000000-0000-4000-8000-000000000003', 'appointments.read'), 'suspended organization revokes effective access');
select throws_ok($$ update public.organization_memberships set status = 'suspended' $$, '42501', null, 'authenticated users cannot edit memberships directly');
select lives_ok($$ insert into public.organization_requests (organization_name) values ('Synthetic Clinic Request') $$, 'user can request onboarding');
select throws_ok($$ update public.organization_requests set status = 'approved' $$, '42501', null, 'requester cannot approve their own request');

set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
select is((select count(*) from public.organization_requests), 0::bigint, 'another account cannot read onboarding requests');

set local role anon;
select throws_ok($$ select * from public.inquiries $$, '42501', null, 'anonymous clients cannot read inquiries');
select ok(public.submit_inquiry('demo', 'Synthetic Tester', 'DEMO@example.test', 'Synthetic demo request.'), 'anonymous clients can submit a valid inquiry');
select ok(not public.submit_inquiry('demo', 'Synthetic Tester', 'bad address', 'Synthetic demo request.'), 'the inquiry RPC validates direct calls');

select * from finish();
rollback;
