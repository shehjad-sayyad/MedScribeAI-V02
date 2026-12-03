# FHIR R4 mapping design

This is a mapping specification for a future exporter. It has not been validated against an external FHIR server or certified profile.

| Resource                                   | Data that can be mapped                                                                        | Omit or require review                                                  |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Patient                                    | Tenant patient ID, recorded name and approved contact fields                                   | Identifiers from other tenants, date of birth or sex when absent        |
| Encounter                                  | Authorized appointment reference, bounded visit times and status mapping                       | Unsupported actual event times                                          |
| Condition and Observation                  | Clinician-entered information after a defined coded schema is available                        | Never infer codes or structured observations from narrative             |
| AllergyIntolerance and MedicationStatement | Patient-entered intake narrative as provenance for human review                                | Do not convert unstructured descriptions into confirmed coded resources |
| MedicationRequest                          | Released manual medication name and instructions, encounter, prescriber and patient references | Unsupported dose units and route coding                                 |
| DocumentReference                          | Authorized document metadata and a private resolvable content reference                        | No public Storage URL or recording by default                           |
| Composition                                | Released SOAP sections and references to authorized encounter resources                        | Drafts, transcripts and unreleased records                              |

A future exporter must validate every generated resource against the selected FHIR R4 profile, verify references within a bundle, and omit fields absent from the source. No inference or terminology enrichment is enabled.
