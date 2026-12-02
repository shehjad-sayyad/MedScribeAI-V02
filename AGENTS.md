# MedScribeAI development rules

Use Next.js App Router, strict TypeScript, pnpm, and Supabase PostgreSQL, Auth and Storage. Keep PostgreSQL authoritative. Validate inputs at the server boundary and enforce tenant and patient access in RLS. Derive roles from verified memberships. Add tests for privileged paths and cross-tenant access.

Use synthetic fixtures only. Keep credentials out of Git, output and browser bundles. Never require paid services or external AI for clinical workflows. Clinicians must review and approve records before patient release. Keep AI disabled until explicitly authorized.

Implement phases in order and maintain PROJECT_STATUS.md with checks and gaps. Preserve unrelated changes. Run lint, type checking, relevant tests and a production build before marking work verified.
