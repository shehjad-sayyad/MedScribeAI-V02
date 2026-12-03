import { z } from "zod";

export const consultationLanguages = {
  en: "English",
  hi: "हिन्दी",
  mr: "मराठी",
  mul: "Mixed languages",
  und: "Unspecified",
} as const;

export const consultationLanguage = z.enum(["en", "hi", "mr", "mul", "und"]);

const positiveRange = z
  .object({
    start: z.number().int().nonnegative(),
    end: z.number().int().positive(),
  })
  .refine(({ start, end }) => end > start, "End must follow start");

export const transcriptSegment = z.object({
  language: consultationLanguage,
  speaker: z.enum(["clinician", "patient", "other", "unknown"]),
  originalText: z.string().min(1).max(20000),
  audioMilliseconds: positiveRange.optional(),
});

export const transcriptEntity = z.object({
  segmentIndex: z.number().int().nonnegative(),
  codePointRange: positiveRange,
  kind: z.enum(["symptom", "medication", "allergy", "observation", "other"]),
});

export const manualTranscriptContract = z
  .object({
    version: z.literal(1),
    segments: z.array(transcriptSegment).min(1).max(200),
    entities: z.array(transcriptEntity).max(200),
  })
  .superRefine(({ segments, entities }, ctx) => {
    entities.forEach(({ segmentIndex, codePointRange }, index) => {
      const segment = segments[segmentIndex];
      if (
        !segment ||
        codePointRange.end > Array.from(segment.originalText).length
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["entities", index],
          message: "Entity span must be inside its original segment",
        });
      }
    });
  });
