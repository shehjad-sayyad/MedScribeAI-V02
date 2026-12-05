# Repeatable local release setup

Use Docker Desktop or Docker Engine, Node.js 24 and pnpm 11.25.0. Start the local Supabase project, apply all pending migrations and copy .env.example to .env.local. Enter the local Supabase URL and publishable key without sharing status output. Use localhost port 3000 as the app URL.

Common commands:

```sh
pnpm install --frozen-lockfile
pnpm exec supabase start
pnpm exec supabase migration up --local
```

Linux/macOS:

```sh
cp -n .env.example .env.local
# Fill the local values in .env.local and set MEDSCRIBE_DEMO_PASSWORD in your shell.
MEDSCRIBE_LOCAL_DEMO=true pnpm demo:seed
pnpm dev
```

Windows PowerShell:

```powershell
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
# Fill the local values in .env.local and set MEDSCRIBE_DEMO_PASSWORD in your shell.
$env:MEDSCRIBE_LOCAL_DEMO = "true"
pnpm demo:seed
Remove-Item Env:MEDSCRIBE_LOCAL_DEMO
pnpm dev
```

Fill the local values in .env.local before starting the app. Use the README demo email list and sign in at localhost port 3000. Platform access requires a real authenticator enrollment. Mailpit listens on port 54324. Use the care testing guide for Chromium and synthetic browser tests. If a port is already occupied, stop only the local process you started, or adjust the configured local project ports and Auth redirect URL together.

## Backup and restore

Keep source, migrations and configuration templates in Git and create a verified source ZIP. Database and private object bytes need separate backups. For a disposable local data backup, run pg_dump inside the local PostgreSQL container using custom format and use docker cp to move that file to a private directory. Backup output can include credential hashes and confidential data. Do not commit or share it. Export Storage objects separately and keep them with the matching database backup.

Test restore into a fresh isolated database with the same PostgreSQL and Supabase versions. Review roles, Auth, object paths, row counts, migrations and policies in the isolated copy before considering any cutover. Do not reset or restore into an existing environment without authorization.

Future hosting requires isolated Supabase Auth, Database and private Storage, TLS, secret management, reliable email, backup and recovery operations, and verified configuration of the session gate and Auth redirects. Do not expose demo credentials or run the demo seed in production.

## Hosted academic showcase

Deployment status is blocked pending authorized hosting and hosted Supabase access. The current deployment target is the existing Next.js application, with Vercel as the first candidate and Netlify as an alternative. Verify the selected account has a free plan and enough capacity before creating resources.

The first public preview can publish the marketing site and isolated fixture walkthrough with Supabase variables unset. For the authenticated showcase, identify a dedicated synthetic-only Supabase project and confirm the migration and restore plan. Apply forward migrations only. Configure Auth site URL and callbacks to match the actual HTTPS origin, keep email verification and MFA enabled, and verify live-session enforcement and private Storage policies. Set the three public application variables in the host dashboard. Keep service credentials in the provider's secret storage. Never run the local seeder against the hosted project.

The document mutation API compares the browser origin with the configured application origin. Use the canonical HTTPS origin as `NEXT_PUBLIC_APP_URL`. Validate host-specific request-size ceilings for uploads and recordings on the actual deployment. Verify all five workspaces, email flows, cross-tenant denials and the disabled AI health response before sharing authenticated demo access.

## Confirmed hosted backend and credential remediation

The intended Vercel project is `medscribeai`. Its dedicated synthetic backend is `supabase-beige-horizon` (project reference `lodpbpjsnorqkxulliua`). Keep browser tests pointed to local Supabase until hosted credentials and schema have been verified.

1. In the selected Supabase dashboard, open **Project Settings → Database** and use the database password reset control. Update only authorized database and pooler integrations in their secret settings. Pause any migration or deployment jobs that might retry with the previous password.
2. Open **Project Settings → API Keys**. Create a fresh secret key only for authorized server-side services that require one, update those consumers, and revoke exposed secret keys. Copy the current publishable key from this project for the browser setting. A legacy `service_role` JWT needs the legacy-key remediation in the next step.
3. Open **Project Settings → JWT Keys** and inventory the signing mode, consumers and legacy API keys. Plan the cutover to replacement signing keys and supported publishable/secret API keys first. Legacy JWT secret rotation or revocation can invalidate active sessions and legacy keys. Confirm the impact, a rollback approach and a maintenance window, then obtain explicit approval before changing signing keys or the legacy JWT secret. Update dependent services, validate new sessions and MFA, and retire the compromised signing material per the dashboard workflow.
4. In Vercel **medscribeai → Settings → Environment Variables**, verify the selected project matches the Supabase integration. Set only the application variables listed below for the intended deployment environment. Keep database credentials and admin keys outside the Next.js app unless a separate authorized operation requires them.
5. With authorized management or CLI access, verify the project and migration history, establish a recoverable backup, review the forward migration plan, and verify Auth and private Storage after applying migrations. Keep hosted seed data synthetic and use a separate provisioning procedure.

Use the following settings in a private local environment file when conducting hosted integration checks. Keep the existing local Docker configuration for the automated suite.

```dotenv
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=https://lodpbpjsnorqkxulliua.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<current publishable key from the selected project>
CLINIC_LOCAL_MAILPIT=false
```

After an HTTPS deployment exists, update the app URL and allowlist the exact Auth callbacks in the selected Supabase project. Verify account confirmation, password recovery and MFA against that deployment.
