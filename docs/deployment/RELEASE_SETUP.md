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
