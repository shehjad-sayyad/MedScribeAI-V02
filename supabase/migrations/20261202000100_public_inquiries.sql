create table public.inquiries (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('contact', 'demo')),
  name text not null check (char_length(name) between 2 and 100),
  email text not null check (char_length(email) between 3 and 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
  message text not null check (char_length(message) between 10 and 2000),
  created_at timestamptz not null default now()
);
alter table public.inquiries enable row level security;
revoke all on public.inquiries from anon, authenticated;
create index inquiries_email_created_idx on public.inquiries (email, created_at desc);

create function public.submit_inquiry(p_kind text, p_name text, p_email text, p_message text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized_email text := lower(trim(p_email));
begin
  if normalized_email is null or char_length(normalized_email) > 254 then
    return false;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(normalized_email, 0));
  if (select count(*) from public.inquiries
      where email = normalized_email and created_at >= now() - interval '1 hour') >= 3 then
    return false;
  end if;

  insert into public.inquiries (kind, name, email, message)
  values (p_kind, trim(p_name), normalized_email, trim(p_message));
  return true;
exception when check_violation or not_null_violation then
  return false;
end;
$$;

revoke execute on function public.submit_inquiry(text, text, text, text) from public;
grant execute on function public.submit_inquiry(text, text, text, text) to anon, authenticated;
