# Care operation contracts

The dynamic workspaces use Supabase sessions and authenticated PostgreSQL procedures. Appointment capacity is enforced by an active-slot unique index and serialized doctor availability creation. Rescheduling cancels and replaces a booking in one transaction. Clinic and doctor checks operate on tenant, branch, active membership and the assigned appointment. Patient access derives from the linked verified email. Organization administrators receive aggregates and audit events without clinical text.

| Area                        | Procedures and read models                                                                                                                                        |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Directory                   | `care_locations`, `care_portal_locations`, `care_doctors`, `care_register_patient`                                                                                |
| Appointments                | `care_create_slot`, `care_open_slots`, `care_book_visit`, `care_change_visit`, `care_visit_list`                                                                  |
| Clinical                    | `care_save_intake`, `care_save_record`, `care_advance_record`, `care_released_records`                                                                            |
| Documents                   | `/api/care/documents` with authenticated download and same-origin upload or delete. `care_document_access` enforces visit ownership and role at the Storage layer |
| Notifications and analytics | `care_read_notification`, `care_branch_activity`, `care_clinic_metrics`, `care_platform_activity`                                                                 |

Clinical draft text, internal transcripts and recordings are kept out of patient release projections. Audit rows omit clinical payload text. File routes use private response headers, file signatures, a size cap, opaque object names and an authorized attachment download. Do not put real health information in the prototype.
