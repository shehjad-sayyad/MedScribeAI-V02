# Non-AI completion checkpoint

| Area | Status | Scope |
| --- | --- | --- |
| Supabase application integration | Implemented locally | Existing SSR client is reused. Proxy covers protected role workspaces and clinical APIs. |
| Manual transcript workstation | Partially implemented | Editable original-language text, counters, exact search and selection, clipboard and confirmation before clearing. Draft saves use the existing record revision guard. |
| Prescriptions | Partially implemented | Optional strength and route are stored per medication. Legacy entries continue to work. No inference or medication recommendations. |
| Legacy functional reference | Available | Use the approved written brief. |
| Visit vitals | Implemented locally | Assigned clinician entry and history. Append-only, audited, and scoped to the visit. |
| Live deployment | Blocked | The target is confirmed. Credential remediation and authorized access are required before hosted migrations. |
| Remaining enterprise work | Pending | Full autosave, coding, vitals, governed feedback, independent review, document comparison, waitlist, richer analytics and final visual acceptance. |

### Draft persistence checkpoint

Existing clinical drafts now support debounced server autosave for SOAP, internal transcript and prescription fields. A database transaction enforces the expected revision, draft-only status and assigned-doctor access. First save and amendment creation remain explicit. Multi-tab conflicts retain unsaved form input in the current tab. Independent review, cross-document comparison and waitlist remain open.

### Independent co-sign checkpoint

Clinic settings, same-branch reviewer assignment, pending review inbox, revision-bound approval, change requests, resubmission and author-visible review history are implemented locally. The assigned reviewer receives a limited note and prescription projection. Reviewer substitution on a pending task and reviewer-side source browsing remain open. The policy applies to new submissions.

Reviewer reassignment now records the reason, notifies the previous and replacement reviewer, and revokes access on the old assignment. The reviewer can browse claim citations and correction history from the active review. Document references include category and page when saved. Document-byte access and audio timestamp citations are pending.

Structured prescriptions now include generic name, strength/dose/duration units and a validated quantity with its unit. Existing records remain readable. The Doctor editor, reviewer display and released record use the same field definitions. Separate prescribing metadata and configurable limits remain open.

The Doctor workspace records structured history for the selected encounter with source, author and explicit documentation state. Corrections preserve earlier entries. Broader longitudinal comparison and the separate medication and allergy registries are pending.

The Doctor workspace includes a patient and branch-scoped medication and allergy registry with reconciliation history. It records supplied observations and provenance. Patient release of the registry and timeline aggregation remain open.

Extended vitals add height, weight, computed BMI, measurement source, and superseding corrections. The Doctor workspace can inspect prior measurements from authorized visits. Trend charts and comprehensive comparison remain open.

Consultation audio now supports pausing, resuming and selecting a WebM audio file for preview and private upload. The editor and API share size limits. Hosted file acceptance and browser compatibility beyond tested Chromium remain open.

The Doctor workspace supports manual transcript segments with speaker labels, elapsed timestamps, original text and append-only corrections. Automatic transcription and diarization remain disabled.

The assigned Doctor workspace compares available prior measurements in per-metric trend charts and tables. Prescriptions can be printed separately from SOAP documentation by the assigned doctor after approval and by the patient after release. Historical date filters, clinical vitals release and configurable medication limits remain open.
