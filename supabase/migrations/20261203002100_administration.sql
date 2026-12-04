create table public.clinic_billing_records (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id),
  reference text not null check(char_length(trim(reference)) between 2 and 80),
  amount_minor integer not null check(amount_minor between 0 and 1000000000),
  currency text not null check(currency in ('INR','USD','EUR','GBP')),
  status text not null check(status in ('open','settled','void')),
  created_at timestamptz not null default now(),
  unique(organization_id,reference)
);
alter table public.clinic_billing_records enable row level security;
revoke all on public.clinic_billing_records from public,anon,authenticated;
grant select on public.clinic_billing_records to authenticated;
create policy clinic_billing_access on public.clinic_billing_records for select to authenticated
  using(public.can_manage_clinic(organization_id) or public.can_review_organization_requests());

create function public.save_clinic_billing(target uuid, bill uuid, label text, amount integer, unit text, state text)
returns void language plpgsql security definer set search_path='' as $$
declare saved uuid;
begin
  perform public.lock_clinic(target);
  if bill is null then
    insert into public.clinic_billing_records(organization_id,reference,amount_minor,currency,status) values(target,trim(label),amount,unit,state) returning id into saved;
  else
    update public.clinic_billing_records set reference=trim(label),amount_minor=amount,currency=unit,status=state
      where organization_id=target and id=bill and status='open' returning id into saved;
    if not found then raise insufficient_privilege; end if;
  end if;
  insert into public.clinic_admin_audit(organization_id,actor_id,event,resource_id)
    values(target,auth.uid(),'Billing record updated',saved);
end;
$$;

create function public.platform_user_directory(search_text text, page_offset int)
returns table(id uuid,email text,created_at timestamptz,verified boolean,operator boolean)
language sql stable security definer set search_path='' as $$
  select u.id,u.email::text,u.created_at,u.email_confirmed_at is not null,p.user_id is not null
  from auth.users u left join public.platform_operators p on p.user_id=u.id
  where public.can_review_organization_requests() and position(lower(left(coalesce(search_text,''),100)) in lower(coalesce(u.email,'')))>0
  order by u.created_at desc,u.id offset greatest(0,least(page_offset,10000)) limit 31
$$;

create function public.platform_set_operator(account uuid, enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(5638721001);
  if not public.can_review_organization_requests() or account=auth.uid() or enabled is null
    or not exists(select 1 from auth.users where id=account and email_confirmed_at is not null)
  then raise insufficient_privilege; end if;
  if enabled then insert into public.platform_operators(user_id) values(account) on conflict do nothing;
  else delete from public.platform_operators where user_id=account;
  end if;
  insert into public.platform_access_audit(actor_id,subject_id,granted) values(auth.uid(),account,enabled);
end;
$$;

create table public.platform_access_audit (
  id bigint generated always as identity primary key,
  actor_id uuid not null references public.profiles(id),
  subject_id uuid not null references public.profiles(id),
  granted boolean not null,
  created_at timestamptz not null default now()
);
alter table public.platform_access_audit enable row level security;
revoke all on public.platform_access_audit from public,anon,authenticated;

revoke execute on function public.save_clinic_billing(uuid,uuid,text,integer,text,text),
 public.platform_user_directory(text,integer),public.platform_set_operator(uuid,boolean) from public,anon;
grant execute on function public.save_clinic_billing(uuid,uuid,text,integer,text,text),
 public.platform_user_directory(text,integer),public.platform_set_operator(uuid,boolean) to authenticated;
