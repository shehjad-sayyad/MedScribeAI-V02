create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create function public.create_account_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;
revoke execute on function public.create_account_profile() from public;
create trigger create_account_profile after insert on auth.users
  for each row execute function public.create_account_profile();
insert into public.profiles (id) select id from auth.users on conflict do nothing;

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 150),
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now()
);

create table public.organization_roles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 100),
  unique (organization_id, name),
  unique (organization_id, id)
);

create table public.permissions (
  code text primary key check (code ~ '^[a-z][a-z_]*([.][a-z][a-z_]*)+$')
);

create table public.organization_role_permissions (
  organization_id uuid not null,
  role_id uuid not null,
  permission_code text not null references public.permissions(code),
  primary key (organization_id, role_id, permission_code),
  foreign key (organization_id, role_id)
    references public.organization_roles(organization_id, id) on delete cascade
);

create table public.organization_memberships (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role_id uuid not null,
  status text not null default 'active' check (status in ('active', 'suspended')),
  primary key (organization_id, user_id),
  foreign key (organization_id, role_id)
    references public.organization_roles(organization_id, id)
);
create index memberships_by_user on public.organization_memberships (user_id, organization_id);

alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_memberships enable row level security;
alter table public.organization_roles enable row level security;
alter table public.permissions enable row level security;
alter table public.organization_role_permissions enable row level security;
revoke all on public.profiles, public.organizations, public.organization_memberships,
  public.organization_roles, public.permissions, public.organization_role_permissions from anon, authenticated;

grant select on public.profiles, public.organizations, public.organization_memberships to authenticated;
create policy profiles_self on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy memberships_self on public.organization_memberships for select to authenticated using (user_id = (select auth.uid()));
create policy organizations_member on public.organizations for select to authenticated using (
  status = 'active' and exists (
    select 1 from public.organization_memberships m
    where m.organization_id = organizations.id and m.user_id = (select auth.uid()) and m.status = 'active'
  )
);

create function public.my_organization_memberships()
returns table (organization_id uuid, organization_name text, role_name text)
language sql stable security definer set search_path = '' as $$
  select o.id, o.name, r.name
  from public.organization_memberships m
  join public.organizations o on o.id = m.organization_id
  join public.organization_roles r on r.organization_id = m.organization_id and r.id = m.role_id
  where m.user_id = (select auth.uid()) and m.status = 'active' and o.status = 'active'
  order by o.name, o.id
$$;

create function public.has_organization_permission(target_organization uuid, requested_permission text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_memberships m
    join public.organizations o on o.id = m.organization_id
    join public.organization_role_permissions p
      on p.organization_id = m.organization_id and p.role_id = m.role_id
    where m.user_id = (select auth.uid()) and m.status = 'active' and o.status = 'active'
      and m.organization_id = target_organization and p.permission_code = requested_permission
  )
$$;
revoke execute on function public.my_organization_memberships() from public;
revoke execute on function public.has_organization_permission(uuid, text) from public;
grant execute on function public.my_organization_memberships() to authenticated;
grant execute on function public.has_organization_permission(uuid, text) to authenticated;
