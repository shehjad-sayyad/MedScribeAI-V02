create policy organizations_platform_operator on public.organizations
  for select to authenticated using ((select public.can_review_organization_requests()));

create table public.platform_organization_status_audit (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  organization_id uuid references public.organizations(id) on delete set null,
  previous_status text not null check (previous_status in ('active', 'suspended')),
  next_status text not null check (next_status in ('active', 'suspended')),
  created_at timestamptz not null default now()
);

alter table public.platform_organization_status_audit enable row level security;
revoke all on public.platform_organization_status_audit from anon, authenticated;
grant select on public.platform_onboarding_audit, public.platform_organization_status_audit to authenticated;
create policy platform_onboarding_audit_verified_operator on public.platform_onboarding_audit
  for select to authenticated using ((select public.can_review_organization_requests()));
create policy platform_status_audit_verified_operator on public.platform_organization_status_audit
  for select to authenticated using ((select public.can_review_organization_requests()));

create function public.set_platform_organization_status(target_organization uuid, new_status text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  old_status text;
begin
  if not public.can_review_organization_requests() then
    raise insufficient_privilege using message = 'Verified platform operator required';
  end if;
  if new_status is null or new_status not in ('active', 'suspended') then
    return false;
  end if;
  select status into old_status from public.organizations where id = target_organization for update;
  if not found or old_status = new_status then
    return false;
  end if;

  update public.organizations set status = new_status where id = target_organization;
  insert into public.platform_organization_status_audit (actor_id, organization_id, previous_status, next_status)
    values (auth.uid(), target_organization, old_status, new_status);
  return true;
end;
$$;
revoke execute on function public.set_platform_organization_status(uuid, text) from public, anon;
grant execute on function public.set_platform_organization_status(uuid, text) to authenticated;
