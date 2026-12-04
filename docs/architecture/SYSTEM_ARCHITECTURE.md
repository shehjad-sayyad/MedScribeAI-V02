# System architecture

```mermaid
flowchart LR
  Browser --> Next[Next.js App Router]
  Next --> Auth[Supabase Auth]
  Next --> API[Supabase Data API]
  API --> DB[PostgreSQL and RLS]
  Auth --> Mail[Local Mailpit or configured Auth email]
```

Public marketing routes render statically where possible. Forms use server actions. The account workspace verifies the Supabase user and reads tenancy data through the authenticated Data API. Next.js refreshes cookies on protected routes via the Supabase SSR adapter. The database is the source of truth for membership and permissions.
