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
# Fill the local values in .env.local before continuing.
MEDSCRIBE_LOCAL_DEMO=true pnpm demo:seed
pnpm dev
```

Windows PowerShell:

```powershell
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
# Fill the local values in .env.local before continuing.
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
