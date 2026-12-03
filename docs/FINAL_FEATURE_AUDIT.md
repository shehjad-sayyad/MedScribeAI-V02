# Final feature audit

Baseline b8480c12bb6668d0f5328bab4cf5bb1181390615. Status is scoped to the synthetic academic installation. Baseline verification passed lint, TypeScript, production build, 6 unit tests, 120 database assertions and 8 Chromium tests.

| Surface                                                      | Baseline status           | Scope and gaps                                                                                                                                                      |
| ------------------------------------------------------------ | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public site and accounts                                     | COMPLETE_AND_TESTED       | 22 public routes, navigation, sign-in, recovery, MFA and validated public inquiries.                                                                                |
| Platform                                                     | PARTIALLY_IMPLEMENTED     | Dashboard, onboarding, status, plans, subscriptions, billing, operator directory and audit. Global suspension, session revocation and inquiry management need work. |
| Clinic                                                       | PARTIALLY_IMPLEMENTED     | Profile, branches, departments, teams, scoped roles, templates, ledger and reports. Closures, print billing and operational detail need work.                       |
| Reception                                                    | PARTIALLY_IMPLEMENTED     | Scoped registration, booking, rescheduling, check-in, call queue and cancellation. Calendar and closure rules remain.                                               |
| Patient                                                      | PARTIALLY_IMPLEMENTED     | Booking, intake, private files, account transfer and released records. Patient print, preferred language and independent recovery remain.                           |
| Doctor                                                       | PARTIALLY_IMPLEMENTED     | Assigned visits, SOAP, audio, PDF, approval, releases, templates and multiple prescriptions. Concurrent edits of a single draft lack a second revision check.       |
| Shared services                                              | PARTIALLY_IMPLEMENTED     | Read state, lifecycle notices and clinic aggregate data. Preference controls, reporting filters and exports remain.                                                 |
| Database and authorization                                   | PARTIALLY_IMPLEMENTED     | Tenant and branch RLS, assigned doctor and patient privileges, private Storage, MFA-bound platform rights. Global account controls and new negative tests remain.   |
| Demo and visuals                                             | COMPLETE_AND_TESTED       | Five local-only accounts, real MFA and 18 dashboard images. Additional workflow views are pending.                                                                  |
| Inference and clinical suggestions                           | DEFERRED_AI               | Disabled health and adapter contract. No operational mock output.                                                                                                   |
| Production recovery, validated interoperability and payments | DEFERRED_EXTERNAL_SERVICE | Depend on verified identity operations, clinical review or external infrastructure.                                                                                 |

Existing migrations keep platform and clinical access separate. Clinic permissions derive from active tenant membership. Reception access is branch-scoped, files are private, and patients can read only released content. Public inquiry mutation is validated and rate-limited. Preserve those boundaries as the missing features are implemented.

## Release checkpoint

The cross-role Chromium journey passed through platform approval, clinic setup and staff invitations, reception and doctor workflows, clinical consultation with two medications, and patient-only record release and printing. The same run checked denial of clinic billing and reporting for reception, and denial of a suspended account's old session after reactivation. The database suite separately checks revision conflicts, branch closures, RLS, and report authorization.

The latest workspace coverage and remaining items are tracked in [PROJECT_STATUS.md](../PROJECT_STATUS.md).

## Enterprise baseline

| Item | Status at 26f8022 |
| --- | --- |
| Calendar grid, continuous autosave, field performance | MISSING |
| Operations metrics, mobile admin performance, localization | PARTIALLY_IMPLEMENTED |
| Prescription strength and route | MISSING |
| Independent clinical review | REQUIRES_CLINICAL_VALIDATION |
| Production identity recovery and payments | DEFERRED_EXTERNAL_SERVICE |
| Validated interoperability | REQUIRES_CLINICAL_VALIDATION |
| External model integration | DEFERRED_AI |

The enterprise milestone adds a scoped calendar with booked visits, open slots and closures. Department and appointment-type filters, drag-and-drop rescheduling and separate unavailability rules remain open. The [USP matrix](product/USP_IMPLEMENTATION_MATRIX.md) identifies the implemented scope and remaining work for each priority.

### P0 continuation

Individual claim provenance, consultation language and the synthetic conditional interview now have working paths in the existing visit workspace. The [USP matrix](product/USP_IMPLEMENTATION_MATRIX.md) describes supported evidence types, review behavior and integration limits. External models stay disabled.
