# Clinic authorization and operation contracts

| Principal                       | Organization profile and configuration                    | Team and invites                                                | Role grants                                                              | Platform controls                  |
| ------------------------------- | --------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------- |
| Organization-wide Clinic Admin  | Read and write within active, enabled tenant              | Directory, invitation lifecycle, member settings                | Protected roles are read-only; delegates only held, eligible permissions | None                               |
| Doctor, Receptionist, Patient   | Account workspace and own memberships                     | Own verified-email invitations                                  | None                                                                     | None                               |
| Branch-scoped custom membership | Branch permission checks honor the active assigned branch | Own verified-email invitations                                  | None                                                                     | None                               |
| MFA-verified platform operator  | Tenant status, plans, subscriptions and feature switch    | Clinic onboarding decision and initial administrator assignment | Platform controls only                                                   | Authorized administrative metadata |

Branch, department, invitation and audit tables use RLS. Writes go through authenticated server actions backed by PostgreSQL RPCs; the database independently checks tenant, role, feature status, and entitlement requirements. Administrative writes append audit events without recording confidential payloads.

- `save_clinic_profile`, `save_clinic_branch`, and `save_clinic_department` validate the active tenant. Branch creation and reactivation check plan capacity.
- `save_clinic_role` edits custom roles only and rejects administrative and clinical grants from tenant administrators.
- `invite_clinic_staff` and `revoke_clinic_invitation` require membership management permission and use tenant-bound record IDs.
- `my_clinic_invitations` and `accept_clinic_invitation` require a matching confirmed Supabase email. Acceptance also checks expiration, revocation, feature status, branch status, and staff capacity.
- `save_clinic_staff` validates branch and department assignments and checks capacity before reactivating a member.
- `has_clinic_branch_permission` is the branch-aware authorization contract for future resource policies. Organization-wide permission checks exclude branch-scoped memberships.

Run the local verification commands in the setup guide. The clinic pgTAP suites exercise tenant denial, grants, branch scope, audit, invitation status and entitlement rules. The Chromium integration test uses independent synthetic browser sessions for platform operator, clinic owner and invited staff, with local Mailpit for delivery.
