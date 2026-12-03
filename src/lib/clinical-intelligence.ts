export const clinicalIntelligence = [
  {
    slug: "claim-verification",
    title: "Clinical Hallucination Detection",
    current:
      "Clinicians can verify individual SOAP claims and document corrections before approving a record.",
    planned:
      "Evaluated automated claim verification and independent review workflows.",
  },
  {
    slug: "multilingual",
    title: "Indian Multilingual Clinical Intelligence",
    current:
      "Patients can use the interview in English, Hindi, or Marathi. Clinicians can record the consultation language while preserving the original text.",
    planned:
      "Evaluated multilingual speech recognition, entity extraction, and expanded localization.",
  },
  {
    slug: "interview",
    title: "Adaptive Clinical Interview Engine",
    current:
      "The synthetic visit interview asks follow-up questions based on prior answers and preserves answer history.",
    planned:
      "Clinic-managed question banks and validated clinical interview content.",
  },
  {
    slug: "evidence",
    title: "Evidence-Linked Clinical Documentation",
    current:
      "Assigned clinicians can cite intake fields, transcript spans, and private visit documents from individual claims.",
    planned:
      "Inline evidence highlighting, multiple sources per decision, and audio timestamps.",
  },
  {
    slug: "timeline",
    title: "Longitudinal Patient Intelligence",
    current:
      "The doctor workspace shows previous encounters and record versions.",
    planned: "A unified timeline and evaluated longitudinal summaries.",
  },
  {
    slug: "feedback",
    title: "Clinician Feedback Learning",
    current:
      "Clinicians can revise their own draft notes and review saved versions.",
    planned:
      "A dedicated, permission-scoped feedback ledger for future model evaluation.",
  },
  {
    slug: "documents",
    title: "Cross-Document Clinical Intelligence",
    current:
      "Authorized users can attach and retrieve categorized visit documents.",
    planned:
      "Side-by-side comparison, structured extraction, and contradiction review.",
  },
  {
    slug: "quality",
    title: "Clinical Documentation Quality Intelligence",
    current:
      "SOAP fields and prescription details are validated before review.",
    planned:
      "Expanded deterministic checks for evidence and consent, followed by evaluated semantic checks.",
  },
] as const;
