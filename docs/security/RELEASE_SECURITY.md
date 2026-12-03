# Release security notes

## Account suspension and revocation

Platform account actions require an active operator and AAL2. An operator cannot target their own account or another current operator through session actions. The privileged procedure serializes changes with operator grants, writes an audit row and deletes Auth sessions for suspension or explicit revocation. Local Supabase Auth uses its ban field to reject new sign-in. Reactivation clears the ban without restoring deleted sessions.

PostgREST checks the authenticated token's session against the current Auth session table. Private care Storage requires the same live session. A previously issued access token therefore cannot continue reading protected REST or private Storage after revocation. The project does not issue public care file links. A user can retain content already downloaded.

The migration configures the local PostgREST pre-request hook. Verify the hook, Supabase version, session schema, and Storage policy behavior again in any deployment target. Do not apply this configuration blindly to a shared database with another pre-request hook.

## Clinical and data boundaries

The latest record revision is checked after locking the appointment for draft saves and transitions. Stale writes and duplicate normalized medication names are rejected. Review and release remain bound to the assigned clinician. Patient print projections require a released version and current linked ownership. Clinical content never goes into browser local storage through the draft guard.

Public requests are length constrained and rate limited per normalized email. Uploads are private, size bounded and MIME/signature validated. App-origin upload checks, SQL parameterization, RLS and access-bound procedures handle common CSRF, injection, and direct-object access risks. This milestone is not an independent penetration test.

Transfers need the current and destination verified accounts. For an inaccessible original account, submit a request to a separately authorized privacy team, verify identity outside the application, approve with dual control and record the evidence and audit reference. The prototype has no self-service recovery bypass or field validation workflow.

Before real patient use, obtain legal, privacy and clinical reviews, defined retention and consent rules, independent validation, deployment and disaster recovery testing, support procedures and monitoring.

### Claim and interview provenance

Assigned clinicians register claims from the latest saved SOAP draft. Registration and review share the appointment lock used by clinical record updates. Supported decisions require a source on the visit. A correction requires the old wording to be removed and the replacement to exist in the saved section. The database blocks submission when any registered claim lacks a current decision supporting the wording or recording the correction. Standard clinical approval still applies after submission.

Claim text, clinical transcript excerpts, and clinician override reasons stay outside the patient release projection. Interview responses remain available to the linked patient and the assigned doctor. Only the assigned doctor receives internal override reasons. The browser receives immutable question versions and the server validates active branches from the pinned version before appending history.
