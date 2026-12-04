# Local care verification

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm exec supabase test db
CLINIC_LOCAL_MAILPIT=true E2E_CARE_STORAGE=true E2E_PORT=3000 \
E2E_PLATFORM_DB_CONTAINER=supabase_db_medscribeai-v02 \
E2E_MAILPIT_URL=http://127.0.0.1:54324 pnpm test:e2e --workers=1
```

The browser tests provision synthetic users only in the named local database. Use `E2E_CHROMIUM_PATH` if using a system Chromium executable. The optional Storage check uses Chromium's fake microphone device and a synthetic report. The SQL tests roll back their fixtures and exercise denied operations as well as the expected lifecycle.
