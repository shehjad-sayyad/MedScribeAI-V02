export const clinicalIntelligence = [
  {
    slug: "claim-verification",
    title: "Clinical Hallucination Detection",
    current:
      "Clinicians can record manual evidence decisions for saved SOAP sections and approve the record before release.",
    planned:
      "Claim-level verification against visit sources and model-generated output.",
  },
  {
    slug: "multilingual",
    title: "Indian Multilingual Clinical Intelligence",
    current:
      "Patients can select English, Hindi, or Marathi for parts of the portal. Intake preserves the original text.",
    planned:
      "Evaluated multilingual speech recognition, entity extraction, and expanded localization.",
  },
  {
    slug: "interview",
    title: "Adaptive Clinical Interview Engine",
    current: "Patients supply structured intake for a scheduled visit.",
    planned:
      "Versioned conditional questions and follow-ups. Clinical question content requires validation.",
  },
  {
    slug: "evidence",
    title: "Evidence-Linked Clinical Documentation",
    current:
      "Assigned clinicians can link saved SOAP sections to original intake fields or the saved manual transcript.",
    planned:
      "More granular claim references, including document pages and audio timestamps.",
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
