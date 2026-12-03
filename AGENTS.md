# MedScribeAI development rules

Use Next.js App Router, strict TypeScript, pnpm, and Supabase PostgreSQL, Auth and Storage. Keep PostgreSQL authoritative. Validate inputs at the server boundary and enforce tenant and patient access in RLS. Derive roles from verified memberships. Add tests for privileged paths and cross-tenant access.

Use synthetic fixtures only. Keep credentials out of Git, output and browser bundles. Never require paid services or external AI for clinical workflows. Clinicians must review and approve records before patient release. Keep AI disabled until explicitly authorized.

Implement phases in order and maintain PROJECT_STATUS.md with checks and gaps. Preserve unrelated changes. Run lint, type checking, relevant tests and a production build before marking work verified.

## Source code persistence and backup

After each major development phase:

1. Save all source files, run the relevant tests and build, and record the results and remaining gaps in `PROJECT_STATUS.md`.
2. Review the Git diff and staged files. Exclude secrets, credentials, generated dependencies, and build outputs.
3. Create a meaningful commit and push it to the authorized GitHub development branch. Verify that the remote branch contains the commit and report the branch name and full commit hash.
4. If the push is unavailable, tell the user promptly and provide a verified, recoverable source archive when possible. Exclude secrets and generated files from the archive.

Preserve the source outside the temporary workspace before reporting a phase as delivered. Never force-push, rewrite repository history, or expose credentials.

Test clinical changes against separate synthetic receptionist, doctor and patient accounts. Clinical record release and private file access must be verified at the database boundary.
