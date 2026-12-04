create table public.organization_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  organization_name text not null check (char_length(trim(organization_name)) between 2 and 150),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  created_at timestamptz not null default now()
);

create unique index one_pending_organization_request_per_user
  on public.organization_requests (requester_id) where status = 'pending';
create index organization_requests_by_user on public.organization_requests (requester_id, created_at desc);
alter table public.organization_requests enable row level security;
revoke all on public.organization_requests from anon, authenticated;
grant select on public.organization_requests to authenticated;
grant insert (organization_name) on public.organization_requests to authenticated;

create policy organization_requests_self_select on public.organization_requests
  for select to authenticated using (requester_id = (select auth.uid()));
create policy organization_requests_self_insert on public.organization_requests
  for insert to authenticated with check (requester_id = (select auth.uid()) and status = 'pending');
