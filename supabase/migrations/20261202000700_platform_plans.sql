create table public.platform_plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z][a-z0-9_]{1,39}$'),
  name text not null check (char_length(trim(name)) between 2 and 100),
  branch_limit int not null check (branch_limit between 1 and 1000),
  staff_limit int not null check (staff_limit between 1 and 100000),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.organization_subscriptions (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  plan_id uuid not null references public.platform_plans(id),
  state text not null check (state in ('trial', 'active', 'ended')),
  trial_ends_on date,
  assigned_at timestamptz not null default now(),
  check ((state = 'trial') = (trial_ends_on is not null))
);

create table public.platform_plan_audit (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  organization_id uuid references public.organizations(id) on delete set null,
  plan_id uuid references public.platform_plans(id) on delete set null,
  event text not null check (event in ('plan_saved', 'manual_subscription_assigned')),
  created_at timestamptz not null default now()
);

alter table public.platform_plans enable row level security;
alter table public.organization_subscriptions enable row level security;
alter table public.platform_plan_audit enable row level security;
revoke all on public.platform_plans, public.organization_subscriptions, public.platform_plan_audit from anon, authenticated;
grant select on public.platform_plans, public.organization_subscriptions, public.platform_plan_audit to authenticated;
create policy platform_plans_operator on public.platform_plans for select to authenticated
  using ((select public.can_review_organization_requests()));
create policy subscriptions_operator on public.organization_subscriptions for select to authenticated
  using ((select public.can_review_organization_requests()));
create policy plan_audit_operator on public.platform_plan_audit for select to authenticated
  using ((select public.can_review_organization_requests()));

create function public.save_platform_plan(plan_code text, plan_name text, max_branches int, max_staff int, enabled boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  saved_id uuid;
begin
  if not public.can_review_organization_requests() then
    raise insufficient_privilege using message = 'Verified platform operator required';
  end if;

  insert into public.platform_plans (code, name, branch_limit, staff_limit, active)
  values (plan_code, trim(plan_name), max_branches, max_staff, enabled)
  on conflict (code) do update set name = excluded.name, branch_limit = excluded.branch_limit,
    staff_limit = excluded.staff_limit, active = excluded.active
  returning id into saved_id;
  insert into public.platform_plan_audit (actor_id, plan_id, event) values (auth.uid(), saved_id, 'plan_saved');
  return saved_id;
end;
$$;

create function public.assign_manual_subscription(target_organization uuid, target_plan uuid, subscription_state text, trial_end date)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_review_organization_requests() then
    raise insufficient_privilege using message = 'Verified platform operator required';
  end if;

  if subscription_state is null or subscription_state not in ('trial', 'active', 'ended')
     or ((subscription_state = 'trial') <> (trial_end is not null))
     or (subscription_state = 'trial' and trial_end < current_date) then
    return false;
  end if;

  perform 1 from public.platform_plans where id = target_plan and (active or subscription_state = 'ended') for share;
  if not found then
    return false;
  end if;

  insert into public.organization_subscriptions (organization_id, plan_id, state, trial_ends_on)
  values (target_organization, target_plan, subscription_state, trial_end)
  on conflict (organization_id) do update
    set plan_id = excluded.plan_id, state = excluded.state, trial_ends_on = excluded.trial_ends_on, assigned_at = now();
  insert into public.platform_plan_audit (actor_id, organization_id, plan_id, event)
    values (auth.uid(), target_organization, target_plan, 'manual_subscription_assigned');
  return true;
end;
$$;
revoke execute on function public.save_platform_plan(text, text, int, int, boolean) from public, anon;
revoke execute on function public.assign_manual_subscription(uuid, uuid, text, date) from public, anon;
grant execute on function public.save_platform_plan(text, text, int, int, boolean) to authenticated;
grant execute on function public.assign_manual_subscription(uuid, uuid, text, date) to authenticated;
