# Clinic Admin workspace

Use synthetic accounts on the local Supabase stack. Register and verify a clinic owner's email through Mailpit, then submit an onboarding request from the account workspace. A platform operator must complete MFA before approving it. The Clinic Admin link appears in the owner’s memberships after approval. Users with multiple eligible memberships can switch clinics from the sidebar.

Use **Organization** to set the name, brand, contact information and IANA timezone. **Branches** and **Departments** support adding, editing, and deactivating records. A department may belong to a branch or cover the whole clinic. The plan’s branch limit applies to active branches. The staff limit includes active administrator memberships. An organization with no subscription can use the local prototype.

Use **Invitations** to choose a team role, email address, and optional branch. Set `CLINIC_LOCAL_MAILPIT=true` in the local environment to send notices into Mailpit on port 54324. Recipients register or sign in with the invited address and verify it before accepting in their account workspace. The invitation ID is a record reference. Acceptance requires the matching verified Supabase identity and expires after seven days. Revocation takes effect immediately.

Use **Doctors**, **Staff**, or **Schedules** to update profiles, availability text, scope, role, or membership status. Professional information entered by administrators is self-reported. The permissions matrix shows database grants. Custom roles can only delegate eligible permissions that the administrator already holds. Protected roles, organization administration privileges, and clinical approval privileges cannot be assigned through the custom role editor.

Patient records, bookings, the waiting queue, clinical templates, billing, notification history, and operational reports depend on later workspaces.
