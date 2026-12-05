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

## Local synthetic demo

Start Docker, run `pnpm install --frozen-lockfile`, `pnpm exec supabase start`, then `pnpm exec supabase migration up --local`. Copy the local Supabase URL and publishable key from the CLI to `.env.local` using `.env.example`. Use `NEXT_PUBLIC_APP_URL=http://localhost:3000`. Set `CLINIC_LOCAL_MAILPIT=true` to exercise invitation emails in Mailpit on port 54324.

Create the disposable accounts with `MEDSCRIBE_LOCAL_DEMO=true pnpm demo:seed`, then start Next.js with `pnpm dev`. The seed requires the default local Docker context and the named local Supabase project. It rejects production mode and hosted Supabase URLs.

Sign in at `http://localhost:3000/login`. Set `MEDSCRIBE_DEMO_PASSWORD` in your shell to a new disposable local password of 16–72 characters before creating fresh demo fixtures. Existing fixtures keep the password used when they were created. Use a separate credential for any hosted environment.

| Role                 | Local demo email                      | Dashboard             |
| -------------------- | ------------------------------------- | --------------------- |
| Platform Super Admin | demo-platform@medscribe.example.test  | `/platform/dashboard` |
| Clinic Admin         | demo-clinic@medscribe.example.test    | `/clinic/dashboard`   |
| Doctor               | demo-doctor@medscribe.example.test    | `/doctor`             |
| Receptionist         | demo-reception@medscribe.example.test | `/reception`          |
| Patient              | demo-patient@medscribe.example.test   | `/patient`            |

For the platform fixture, sign in, open the Platform workspace, choose **Set up authenticator**, add the displayed key to a local authenticator and verify a current code. No MFA shortcut is installed. The fixtures contain synthetic data only.

Capture the public and role dashboards at three widths with `MEDSCRIBE_LOCAL_DEMO=true node scripts/capture-demo.mjs` against a running local server. Use a fresh platform MFA fixture. The optional `DEMO_CLEANUP_PLATFORM_MFA=true` removes the screenshot run's authenticator from the disposable platform account.

## Architecture and feature boundaries

Next.js App Router, React, strict TypeScript, Tailwind, Supabase Auth, PostgreSQL RLS and private Supabase Storage make up the application. Vitest, pgTAP and Playwright cover unit, policy and browser behavior.

| Workspace | Main permissions and operations                                                                   |
| --------- | ------------------------------------------------------------------------------------------------- |
| Platform  | MFA-gated clinic onboarding, feature availability, subscriptions and aggregate activity           |
| Clinic    | Tenant settings, branches, departments, staff invitations, delegated roles and clinic reporting   |
| Reception | Scoped registration, available appointment slots, check-in and queue                              |
| Doctor    | Assigned encounters, drafts, manual prescriptions, review, release and private recordings         |
| Patient   | Linked identity, appointment booking, intake, private uploads, released records and notifications |

The [care workflow](docs/user-guides/CLINICAL_WORKFLOW.md), [care API](docs/api/CARE_CONTRACTS.md), [AI contract](docs/api/AI_CONTRACT.md), [verification guide](docs/testing/CARE_TESTS.md), and [project tracker](PROJECT_STATUS.md) describe current behavior and remaining work. AI health reports disabled. Production configuration, clinical validation and real patient data are outside the academic demo.

### Configuration

| Setting                                | Local value or purpose                                                            |
| -------------------------------------- | --------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_APP_URL`                  | `http://localhost:3000` for verification and recovery links                       |
| `NEXT_PUBLIC_SUPABASE_URL`             | Local API URL from `pnpm exec supabase status`, normally `http://127.0.0.1:54321` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key from local Supabase status                                        |
| `CLINIC_LOCAL_MAILPIT`                 | Set to `true` to send staff invitation notifications to local Mailpit             |
| `MEDSCRIBE_DEMO_PASSWORD`              | Shell-only password for fresh local demo accounts and screenshot capture          |
| `MEDSCRIBE_LOCAL_DEMO`                 | Explicit shell opt-in for disposable account seeding and screenshot capture       |

Use Node 24 and pnpm 11.25.0. Apply migrations before starting the app. The Next.js app uses the publishable key and the signed-in user's session; database policies and narrowly scoped procedures enforce tenant, branch, patient and MFA authorization. The local seed script reads the local administrative credential in memory. Keep administrative keys out of `.env.local` for the Next.js app.

Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm exec supabase test db`, and `pnpm build`. Run the full cross-role Chromium suite using the [care verification guide](docs/testing/CARE_TESTS.md). For local production mode, run `pnpm build && pnpm start --hostname 127.0.0.1 --port 3000`.

### Hardening coverage

The platform operator directory supports search and audited grants/removals. Clinic administrators manage manual billing records and clinician guidance templates. Doctors can record up to five medications in a version. The patient account link workflow requires the current owner to request a transfer and the intended verified account to accept before expiry. Clinic patient operations summaries contain no clinical records.

[Responsive dashboard screenshots](docs/screenshots/README.md) · [Hardening audit](docs/design/HARDENING_AUDIT.md)

## Final academic release

MedScribeAI connects synthetic clinic onboarding, registration, appointment management, care documentation, release, and reporting in one role-scoped application. The project addresses handoff between the scheduling and clinical teams while exposing only the patient's authorized released information.

- Application routes and server actions live in `src/app`. Shared UI and server integrations are in `src/components` and `src/lib`.
- Database changes are in `supabase/migrations`, policy tests in `supabase/tests`, browser scenarios in `tests/e2e`, and disposable demo automation in `scripts`.
- The release adds session revocation, global account suspension, draft revision checks, patient print views, branch closures, platform inquiries, printable ledgers, dated CSV reports and appointment notification preferences.
- Patient heading and intake translations are provided in English, Hindi and Marathi. The rest of the site remains primarily English.
- Known gaps include continuous clinical autosave, independent clinical review and identity recovery operators, complete localization, verified interoperability export, and production deployment validation.

[Windows, Linux/macOS, backup, restoration and future deployment](docs/deployment/RELEASE_SETUP.md) · [Feature audit](docs/FINAL_FEATURE_AUDIT.md) · [Security notes](docs/security/RELEASE_SECURITY.md) · [Performance](docs/design/PERFORMANCE.md) · [FHIR mapping design](docs/api/FHIR_R4_MAPPING.md) · [AI handoff](docs/ai/MODEL_HANDOFF.md)

### Enterprise branch

Open `/product-tour` for the public synthetic journey and `/clinical-intelligence` for the eight capability areas. Reception has a branch calendar. Assigned clinicians can record manual evidence decisions against saved SOAP sections and visit intake or a transcript. See the [implementation matrix](docs/product/USP_IMPLEMENTATION_MATRIX.md) for limits and model dependencies.

### Claim verification and interviews

In a synthetic encounter, save a SOAP draft, register an exact excerpt under **Clinical claims**, then record a manual decision and source. A supported claim requires an accessible citation. Edits require a fresh review before submitting the draft. To record a correction, update the SOAP text first and use the exact saved replacement. Clinical approval and release remain separate steps.

The synthetic visit preparation interview branches on prior answers, retains versioned history and supports an audited clinician override. Interview questions are examples for testing the workflow. Consultation language is recorded separately from the original text. Structured transcript and entity contracts are available for later integration.

### Hosted deployment status

A public HTTPS deployment is pending provider access. The local application uses Next.js with Supabase PostgreSQL, Auth, private Storage and RLS. The public product tour uses synthetic fixtures. See the [hosted release requirements](docs/deployment/RELEASE_SETUP.md#hosted-academic-showcase) for the staged marketing preview and authenticated environment.

### Non-AI workstation checkpoint

The Doctor workspace includes internal transcript editing with counts, exact-text find and selection, clipboard copy, and confirmed clearing. Use **Save draft** to persist changes. Prescriptions support optional strength and route per medication. See the [completion matrix](docs/product/FINAL_COMPLETION_MATRIX.md) for scope and remaining work.

Assigned clinicians can record structured vitals on an active encounter. The visit shows recent observations, while database authorization keeps them internal to the assigned clinician. See the [hosted credential remediation guide](docs/deployment/RELEASE_SETUP.md#confirmed-hosted-backend-and-credential-remediation) before connecting the confirmed hosted project.

### Clinical draft autosave

Create a clinical draft explicitly with **Save draft**. Subsequent SOAP, transcript, and prescription form edits autosave after a short pause. The editor shows save state, the last successful save time, and retry for failures. Use **Save draft** to refresh the review panel before opening a new review. Autosave is revision-checked and excludes approved records, released records, and amendment creation.

Unsaved entries stay in the current tab. Keep the tab open if a network error or revision conflict occurs. Conflicting writes are rejected, and the app does not persist unsaved clinical data in browser storage.

### Independent clinical review

Clinic administrators can require a co-sign for new submissions in **Clinic → Settings**. Authors can assign an eligible clinician from the same branch. The reviewer opens **Doctor → Pending independent reviews** to review the saved SOAP and prescriptions for the assigned revision, then co-signs or requests changes with a comment. The author can revise and resubmit after a change request. Release continues through the existing authorized workflow.

The reviewer receives a limited projection of the assigned draft and does not receive direct chart, transcript or document access through this feature. The clinic policy applies when a draft enters review. Existing submissions keep their approval path, including an assigned co-sign if one was requested. Co-signing is an internal approval.

In the Doctor editor, medication entries can include a generic name, separate units, and a dispensing quantity. Enter the quantity and its unit together. The authorized reviewer and released-record views show the saved fields.

Doctors can add structured history under the visit's patient context. Unknown, uncertain and not-documented values are explicit. The stored source and timestamp remain visible when an entry is corrected. History entries in this panel are scoped to the assigned visit and remain internal.

For an unverified local account, open `/login`, expand **Resend verification email**, and enter the account email. Open the newest message in Mailpit using the same browser that requested it. For an invalid or expired password reset link, request a new one from `/forgot-password`.
