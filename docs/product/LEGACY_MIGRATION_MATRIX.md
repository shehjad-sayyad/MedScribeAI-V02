# MedScribe Lite migration matrix

This inventory uses the supplied feature brief and the source at the verified main baseline. The written brief is the approved legacy reference.

| Legacy feature | Current implementation | Remaining |
| --- | --- | --- |
| Encounter context | Assigned visit, intake, demographics, prior encounters | Structured vitals are recorded per visit. Broader longitudinal observations remain. |
| Audio | Existing consented recording and private playback/download | Existing-file upload workflow and hosted size verification |
| Transcript | Internal manual edit, find, select, copy, clear and counts | Structured speaker editing, timestamps and explicit original/corrected comparison |
| SOAP and prescriptions | Versioned manual draft, clinician review, release, and separate optional strength and route | Autosave, independent review and richer prescription controls |
| Evidence | Manual claim records, references, and auditable decisions | Expanded evidence comparison, coding and document annotation |
| Safety and coding | Manual verification and deterministic presence checks | Validated coding library and clinically reviewed safety rules |
| AI generation | Disabled health response and future contracts | Model handoff and validation in a separate phase |
| Sample and public walkthrough | Synthetic product tour and guarded local seed | Richer case library and expanded demonstrations |

Draft autosave now extends the existing SOAP, transcript and prescription editor. First save and amendment creation remain explicit, and clinical review actions use saved revisions.

Clinician verification now includes independent revision-bound co-sign, change requests and resubmission within the V02 workflow.

Doctor patient context now includes classified visit-history entries and append-only corrections alongside the existing patient intake.

The clinician can record and reconcile medication and allergy information in the structured patient registry.

The visit-vitals panel now includes height, weight, BMI, sources and correction history.

Consultation audio controls now include pause, resume, elapsed recording time, and private WebM file import.

The Doctor workspace supports manual transcript segments with speaker labels, elapsed timestamps, original text and append-only corrections. Automatic transcription and diarization remain disabled.
