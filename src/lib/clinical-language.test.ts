import { expect, test } from "vitest";
import { manualTranscriptContract } from "./clinical-language";

test("preserves mixed-language text and rejects entity spans outside it", () => {
  const originalText = "मला थकवा आहे · tired";
  const value = {
    version: 1,
    segments: [{ language: "mul", speaker: "patient", originalText }],
    entities: [
      {
        segmentIndex: 0,
        codePointRange: { start: 0, end: 3 },
        kind: "symptom",
      },
    ],
  };
  expect(manualTranscriptContract.parse(value).segments[0].originalText).toBe(
    originalText,
  );
  value.entities[0].codePointRange.end = 200;
  expect(manualTranscriptContract.safeParse(value).success).toBe(false);
});
