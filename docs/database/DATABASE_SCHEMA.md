# Current database schema

- `profiles` is keyed by verified Supabase Auth account ID. Signup metadata supplies no privileges.
- `organizations` owns roles and memberships. Composite foreign keys prevent assigning a role from another organization.
- `permissions` and `organization_role_permissions` store granular grants.
- `organization_requests` stores the requesting account, proposed name, and review state. The unique pending index serializes duplicate requests.
- `inquiries` stores public contact and demo requests. Public roles can submit through a restricted RPC and cannot query the table.

```mermaid
erDiagram
  PROFILES ||--o{ ORGANIZATION_MEMBERSHIPS : holds
  ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERSHIPS : scopes
  ORGANIZATIONS ||--o{ ORGANIZATION_ROLES : defines
  ORGANIZATION_ROLES ||--o{ ORGANIZATION_MEMBERSHIPS : assigned
  ORGANIZATION_ROLES ||--o{ ORGANIZATION_ROLE_PERMISSIONS : grants
  PERMISSIONS ||--o{ ORGANIZATION_ROLE_PERMISSIONS : describes
  PROFILES ||--o{ ORGANIZATION_REQUESTS : requests
```

Platform operator assignments are stored in `platform_operators`. The platform review function provisions approved tenants transactionally. `platform_onboarding_audit` and `platform_organization_status_audit` store review and status changes, including the actor ID and timestamp.

`platform_plans` stores plan metadata and limits. `organization_subscriptions` holds one current manual assignment per organization and validates trial dates. Changes are recorded in `platform_plan_audit`. All three tables are restricted to MFA-verified platform operators.

## Clinic administration

Clinic branches and departments are tenant-scoped. Composite foreign keys bind department branches, role assignments, invitations and staff scope to the same organization. A staff membership can carry one branch and one department; branch-scoped permission checks reject organization-wide use. The clinic invitation directory uses RLS and reports expired states from database time. Administrative writes append events to the clinic audit log.

## Care workflow

Care tables store organization-scoped patient registrations, doctor availability slots, appointments, intake and versioned clinical notes. The visit projection relies on RLS. Private patient documents and internal recordings use Supabase Storage with visit-scoped object policies. Notifications and aggregate analytics carry no confidential clinical text.
