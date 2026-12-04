-- Supabase grants default function privileges directly to its API roles.
revoke execute on function public.create_account_profile() from anon, authenticated;
revoke execute on function public.my_organization_memberships() from anon;
revoke execute on function public.has_organization_permission(uuid, text) from anon;
revoke execute on function public.is_platform_operator() from anon;
revoke execute on function public.can_review_organization_requests() from anon;
revoke execute on function public.review_organization_request(uuid, boolean) from anon;
