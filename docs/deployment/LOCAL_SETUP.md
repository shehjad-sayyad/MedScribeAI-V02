# Local setup

Install Docker, Node.js 24 and pnpm 11.25.0. In the repository run:

```sh
pnpm install --frozen-lockfile
pnpm exec supabase start
cp -n .env.example .env.local
```

Copy the local API URL and **publishable** key from the CLI into the ignored `.env.local` file. Keep the service role key out of the Next.js configuration. For the default local setup, use `http://localhost:3000` consistently for the app and email links. Restart Next.js after setting the variables.

Use the local Mailpit inbox on port 54324 to open confirmation and recovery emails. Use a synthetic address such as `student@example.test`. Run `pnpm exec supabase test db` to exercise the policies with transaction-scoped synthetic fixtures.

To run the full local browser checks after building:

```bash
pnpm build
E2E_PORT=3000 E2E_MAILPIT_URL=http://127.0.0.1:54324 pnpm test:e2e
```

Stop your development server before running the integration suite so Playwright can use the canonical port. Browser integration tests create their own synthetic accounts and requests. Run them against a disposable local Supabase project.

For the optional platform browser test, also set `E2E_PLATFORM_DB_CONTAINER=supabase_db_medscribeai-v02`. It grants and removes privileges on a generated synthetic account in the local container.

Apply pending migrations with `pnpm exec supabase migration up --local` when reusing an existing local database. To exercise clinic invitation email, set `CLINIC_LOCAL_MAILPIT=true` for the running application or browser test command.

For clinical workflows keep Storage enabled. Run the [care verification commands](../testing/CARE_TESTS.md) against disposable synthetic data.
