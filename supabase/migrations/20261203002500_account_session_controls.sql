create table public.platform_session_audit (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  subject_id uuid references public.profiles(id) on delete set null,
  action text not null check(action in ('suspend','reactivate','revoke')),
  created_at timestamptz not null default now()
);
alter table public.platform_session_audit enable row level security;
revoke all on public.platform_session_audit from public,anon,authenticated;
grant select on public.platform_session_audit to authenticated;
create policy platform_session_audit_mfa on public.platform_session_audit for select to authenticated
  using ((select public.can_review_organization_requests()));

create function public.medscribe_session_active()
returns boolean language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from auth.users u join auth.sessions s on s.user_id=u.id
    where u.id=auth.uid() and s.id::text=auth.jwt()->>'session_id'
      and (u.banned_until is null or u.banned_until<=now())
      and (s.not_after is null or s.not_after>now())
  )
$$;
revoke execute on function public.medscribe_session_active() from public,anon;
grant execute on function public.medscribe_session_active() to authenticated;

create function public.medscribe_api_session_guard()
returns void language plpgsql stable security definer set search_path='' as $$
begin
  if auth.jwt()->>'role'='authenticated' and not public.medscribe_session_active() then
    raise insufficient_privilege using message='This session was revoked or the account is unavailable';
  end if;
end;
$$;
revoke execute on function public.medscribe_api_session_guard() from public;
grant execute on function public.medscribe_api_session_guard() to anon,authenticated,service_role;
alter role authenticator set pgrst.db_pre_request='public.medscribe_api_session_guard';
notify pgrst,'reload config';

create policy care_storage_active_session on storage.objects as restrictive for all to authenticated
  using (bucket_id<>'care-private' or (select public.medscribe_session_active()))
  with check (bucket_id<>'care-private' or (select public.medscribe_session_active()));

create function public.platform_change_account_session(account uuid, operation text)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(5638721001);
  if not public.can_review_organization_requests() or account is null or account=auth.uid()
     or not coalesce(operation in ('suspend','reactivate','revoke'),false)
     or exists(select 1 from public.platform_operators where user_id=account)
     or not exists(select 1 from public.profiles where id=account)
  then raise insufficient_privilege; end if;

  if operation='suspend' then
    update auth.users set banned_until='2099-12-31 00:00:00+00' where id=account;
  elsif operation='reactivate' then
    update auth.users set banned_until=null where id=account;
  end if;
  if operation in ('suspend','revoke') then
    delete from auth.sessions where user_id=account;
  end if;
  insert into public.platform_session_audit(actor_id,subject_id,action)
    values(auth.uid(),account,operation);
end;
$$;
revoke execute on function public.platform_change_account_session(uuid,text) from public,anon;
grant execute on function public.platform_change_account_session(uuid,text) to authenticated;

create function public.platform_account_status(account_ids uuid[])
returns table(id uuid,suspended boolean)
language sql stable security definer set search_path='' as $$
  select u.id,coalesce(u.banned_until>now(),false) from auth.users u
    where public.can_review_organization_requests() and u.id=any(account_ids) limit 31
$$;
revoke execute on function public.platform_account_status(uuid[]) from public,anon;
grant execute on function public.platform_account_status(uuid[]) to authenticated;

-- Avoid creating a platform operator who cannot authenticate.
create function public.platform_require_active_operator_account()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if exists(select 1 from auth.users where id=new.user_id and banned_until>now()) then
    raise insufficient_privilege using message='Reactivate the account before granting operator access';
  end if;
  return new;
end;
$$;
revoke execute on function public.platform_require_active_operator_account() from public,anon,authenticated;
create trigger platform_operator_active_account before insert on public.platform_operators
  for each row execute function public.platform_require_active_operator_account();
