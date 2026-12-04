# Architecture decisions

## Single Next.js application

Public pages and authenticated workflows share the App Router. Server actions handle mutations from browser forms. The same Supabase SSR adapter provides session cookies on the server and refreshes sessions in the request proxy.

## PostgreSQL tenant enforcement

Memberships are relational data linked to verified user IDs. A composite key binds each assignment to a role within the same organization. Read policies and narrowly scoped functions enforce authorization even if browser requests bypass the user interface.

## No external AI dependency

The initial deployment prioritizes manual clinical workflows. AI integrations and their control plane follow after authorization and release boundaries have been implemented and tested.
