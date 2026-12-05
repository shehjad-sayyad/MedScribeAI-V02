# Eight core capabilities

Priority 0 starts with manual evidence review, existing multilingual intake and a public walkthrough. The application remains synthetic and has no inference provider.

| Priority | Capability | Verified implementation scope or existing baseline | Next database and UI work | AI dependency |
| --- | --- | --- | --- | --- |
| P0 | Clinical Hallucination Detection | Assigned clinician can append a manual decision on a saved SOAP section. Includes source text, revision, reviewer and audit. Database tests cover stale writes, missing sources and patient denial. | Individual claim registry, correction linkage, independent review requirements and claim gating. | Evaluated faithfulness verification. |
| P0 | Indian Multilingual Clinical Intelligence | Selected patient screens support English, Hindi and Marathi. Intake and manual transcripts retain original text. | Language metadata, full UI coverage and multilingual clinical entity schema. | Evaluated speech recognition, language identification and entity extraction. |
| P0 | Adaptive Clinical Interview Engine | Existing structured intake form. The public tour describes the workflow. | Versioned question bank, conditions, responses, progress, overrides and deterministic rule tests. Clinical content requires validation. | Optional evaluated question selection. |
| P0 | Evidence-Linked Clinical Documentation | The clinician can link a saved SOAP section to a recorded intake field or a saved transcript. The source and reviewed text are preserved. | Individual claim references, document page and audio timestamp models, and an evidence viewer for those sources. | Future automatic evidence extraction. |
| P1 | Longitudinal Patient Intelligence | Assigned clinicians can see recent encounters and version history. | A scoped unified timeline, medication and allergy history, and comparison tests. | Evaluated longitudinal summaries. |
| P1 | Clinician Feedback Learning | Manual draft editing exists. Model feedback remains pending. | Authorized feedback dataset, review, provenance and privacy-controlled export. | Evaluated models and governance. |
| P1 | Cross-Document Clinical Intelligence | Private categorized files exist with visit authorization. | Secure comparison and structured manual extraction. | Evaluated OCR and contradiction analysis. |
| P1 | Clinical Documentation Quality Intelligence | SOAP and prescriptions are checked before review. | Evidence, consent and completeness dashboard with deterministic checks and tests. | Optional evaluated semantic assessment. |

## P0 clinical workflow continuation

| Capability | Implemented scope | Open work |
| --- | --- | --- |
| Claim verification | Register exact SOAP excerpts and append case-specific decisions and corrections. The database blocks submission of a draft with unresolved or stale registered claims. Approval and release still require the assigned clinician. | Multiple references per individual decision, independent reviewer assignment, validated operating policy and any AI verification. |
| Multilingual workflows | Localized interview in English, Hindi and Marathi, more patient labels, audited encounter language, and a versioned original-text transcript/entity validation contract. | Full localization, segment-level evidence links, offline evaluation and verified language models. |
| Adaptive interview | Deterministic branching and progress, version pinning, server validation, append-only answer history and assigned clinician overrides. The database bank is configured through migrations. | Clinic-managed bank editing and publishing, optional/free-text question types and clinically validated banks. |
| Claim evidence | Exact intake-field snapshots, transcript spans, and same-visit private document references with optional clinician-entered PDF page number. Decisions retain the record revision; correction requires a saved replacement. | PDF page-count verification, range highlighting, multiple sources per decision, historical encounter and audio timestamp citations. |

The doctor draft also displays a deterministic presence checklist for SOAP sections, intake and current-revision claim reviews. Prescription and consent-specific status, longitudinal history expansion, feedback governance and cross-document comparison remain open.

Visit vitals extend the longitudinal foundation with structured observations for the selected visit. Cross-visit comparison and patient-facing release of structured vitals remain open.

The clinical documentation foundation now persists timed edits to existing drafts using the same revision guard as manual saves. Evidence reviews remain revision-specific. Save the draft explicitly to refresh the review panel before continuing.

Independent clinical co-sign adds a revision-specific human approval path to the clinical verification and documentation quality foundations. It gates approval of assigned submissions, preserves history, and uses controlled reviewer access. Broader feedback exports and document intelligence remain separate work.

The claim verification and evidence foundations now provide assignment-scoped reviewer access to claim excerpts, citations, and corrections. Active-revision and reviewer checks remain in PostgreSQL. Reviewer reassignment removes access from the prior assignee.

The documentation quality foundation now validates entered prescription quantities and units at the database boundary. Historical and released records preserve entered structured fields. No medication recommendation is generated.

Structured visit history adds sourced, timestamped observations and correction history to the longitudinal foundation. The UI preserves unknown, uncertain and not-documented states. Cross-visit aggregation and release rules remain pending.

The longitudinal foundation now includes a patient medication and allergy registry with sourced statuses and append-only reconciliation. The current view is scoped to the visit's branch.

The longitudinal foundation now includes provenance-aware vitals and a limited view of prior measurements from assigned visits. BMI is arithmetic based on the recorded height and weight. The display generates no interpretation or diagnosis.

Consent-based audio now supports pause, resume and private WebM import in preparation for a future validated transcript workflow. ASR and diarization remain disabled.

The Doctor workspace supports manual transcript segments with speaker labels, elapsed timestamps, original text and append-only corrections. Automatic transcription and diarization remain disabled.

Independent reviewers can download private documents cited in the submitted revision while their assignment is active. Recorded PDF page numbers are shown beside the download. Audio timestamp citations and inline page navigation remain open.

A clinical claim can now cite an exact transcript segment revision or a private WebM recording at a clinician-entered offset. The reviewer can inspect the stored segment excerpt and play the cited recording during an active assignment. Manual safety reviews capture a source, claim link, clinician acknowledgement and resolution. Deterministic claim flags indicate missing sources and recorded contradictions. Consent and prescription checklist acceptance and broader USP workflows remain open.
