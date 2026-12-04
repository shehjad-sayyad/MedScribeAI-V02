grant select on public.platform_access_audit to authenticated;
create policy platform_access_audit_mfa on public.platform_access_audit for select to authenticated
  using ((select public.can_review_organization_requests()));
