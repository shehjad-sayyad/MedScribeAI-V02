# MedScribeAI 2.0

MedScribeAI is an academic healthcare software prototype. The current implementation includes the public site, Supabase-backed contact and demo requests, account flows, and tenant membership and onboarding, and MFA-protected platform administration for organization status, manual subscriptions and audit history. Approved Clinic Admins can configure branches and departments, manage team roles, and invite staff. Use synthetic patient data only.

## Run locally

Use Node.js 24 and pnpm 11.25.0.

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Next.js serves the public site on port 3000. See [local setup](docs/deployment/LOCAL_SETUP.md) to enable forms and account flows with local Supabase and local email. The public site runs with no service credentials.

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
```

For the browser suite, install Chromium with `pnpm exec playwright install chromium` or set `E2E_CHROMIUM_PATH` to a compatible installed executable. To run database policy tests against the local Supabase stack, use `pnpm exec supabase test db`.

See the [development plan](DEVELOPMENT_PLAN.md) and [implementation tracker](PROJECT_STATUS.md) for scope and verification.

See the [Clinic Admin guide](docs/user-guides/CLINIC_ADMIN.md) for the onboarding and staff workflows.

The [synthetic care workflow](docs/user-guides/CLINICAL_WORKFLOW.md) connects reception, patient intake and clinician release. The [care verification guide](docs/testing/CARE_TESTS.md) covers the local cross-role browser run.
