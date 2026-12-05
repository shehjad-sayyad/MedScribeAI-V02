export const prescriptionFields = [
  ["medication", "Medication", 200],
  ["generic_name", "Generic name", 200],
  ["strength", "Strength", 120],
  ["strength_unit", "Strength unit", 40],
  ["dosage", "Dose", 120],
  ["dose_unit", "Dose unit", 40],
  ["route", "Route", 120],
  ["frequency", "Frequency", 120],
  ["duration", "Duration", 120],
  ["duration_unit", "Duration unit", 40],
  ["quantity", "Quantity", 12],
  ["quantity_unit", "Quantity unit", 40],
  ["instructions", "Instructions", 1000],
] as const;

export type PrescriptionFields = Partial<
  Record<(typeof prescriptionFields)[number][0], string>
>;
