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
