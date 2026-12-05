import { prescriptionFields } from "@/lib/prescription-fields";

export const draftTextFields = [
  ["subjective", "Subjective"],
  ["objective", "Objective"],
  ["assessment", "Assessment"],
  ["plan", "Plan"],
  ["transcript", "Transcript"],
] as const;

export function compareDraft(form: FormData, saved: Record<string, string>) {
  const fields = [
    ...draftTextFields,
    ...Array.from({ length: 5 }, (_, index) =>
      prescriptionFields.map(
        ([name, label]) =>
          [`${name}-${index}`, `Medication ${index + 1} · ${label}`] as const,
      ),
    ).flat(),
  ];
  return fields.flatMap(([name, label]) => {
    const local = String(form.get(name) ?? "").trim();
    const remote = saved[name] ?? "";
    return local === remote ? [] : [{ name, label, local, remote }];
  });
}
