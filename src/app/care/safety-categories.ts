export const safetyCategories = {
  allergy: "Medication allergy",
  duplicate: "Duplicate medication",
  interaction: "Drug interaction",
  condition: "Drug and condition conflict",
  prescription: "Prescription completeness",
  consent: "Missing consent",
  evidence: "Missing evidence",
  unsupported: "Unsupported claim",
  contradiction: "Contradictory documentation",
  information: "Missing clinical information",
} as const;
