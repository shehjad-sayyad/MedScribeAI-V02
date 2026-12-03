# MedScribeAI development plan

| Phase                          | Deliverables                                                                                                        |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| 0. Assessment                  | Inspect checkout, toolchain and service prerequisites                                                               |
| 1. Foundation                  | Strict Next.js, Tailwind, component conventions, validation, tooling and tests                                      |
| 2. Marketing                   | Responsive public routes, SEO, contact and demo requests                                                            |
| 3. Identity                    | Supabase SSR, account lifecycle, tenant membership, custom roles, RLS tests                                         |
| 4. Platform administration     | Controlled operator bootstrap, organizations, plans, security and audit                                             |
| 5. Clinic administration       | Clinic configuration, staff invitations, roles, scopes and availability. Dependent workflows follow in later phases |
| 6. Patient operations          | Patient registration, appointments, queue, intake and portal                                                        |
| 7. Clinical workstation        | Encounters, SOAP, authorized audio and files, approval and release, prescriptions                                   |
| 8. Notifications and reporting | In-app notifications, optional email, real-data analytics and audit                                                 |
| 9. AI foundation               | Disabled gateway, task and model registries, synthetic mocks, future Google Cloud instructions                      |
| 10. Release preparation        | Security and workflow tests, responsive checks, CI and deployment guide                                             |

Acceptance requires tested tenant isolation and working end-to-end clinic workflows without AI or paid infrastructure.

## Enterprise capability order

Implement the four priority-zero capabilities before expanding the four priority-one workflows. Track individual manual workflows, their authorization tests, and model dependencies in the [USP implementation matrix](docs/product/USP_IMPLEMENTATION_MATRIX.md).

### Remaining after the P0 workflow checkpoint

Expand the bank management UI and evidence viewer before extending the longitudinal timeline, governed feedback, and private document comparison. The draft checklist is limited to saved-field presence. Autosave, prescription strength and route, advanced calendar operations, analytics, and the remaining marketing motion work are still open.
