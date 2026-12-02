# Supabase setup

The local CLI configuration supports development without a hosted service. To use a dedicated hosted development project, apply the versioned migrations from `supabase/migrations` through the Supabase CLI after verifying the destination. Use an isolated project with synthetic data.

Set the Supabase Auth Site URL to the application origin and enable email confirmation. Allow the application’s `/auth/callback/signup` and `/auth/callback/recovery` URLs as redirect destinations. With Supabase’s built-in email templates, open links in the same browser that requested them so the app can complete PKCE. For cross-browser confirmation, the optional templates in `supabase/templates` send token hashes to the application’s `/auth/confirm` callback. Configure email delivery before testing with external addresses.

Copy the project URL and publishable key from the Supabase Connect panel to the Next.js environment. Store credentials in environment settings. No service role key is required by the application.

Enable TOTP enrollment and verification in Auth settings to use the account security screen.
