import { describe, expect, it } from "vitest";
import { prepareDraft, validateProviderResponse } from "./contracts";

describe("disabled AI integration boundary", () => {
  it("rejects a request without an explicitly injected provider", async () => {
    await expect(
      prepareDraft({ model: "clinical-summary", text: "Synthetic input" }),
    ).rejects.toThrow("disabled");
  });

  it("rejects an invalid provider response", () => {
    expect(() =>
      validateProviderResponse({
        model: "clinical-summary",
        draft: "",
        unexpected: true,
      }),
    ).toThrow();
  });

  it("accepts only validated synthetic drafts from an injected test adapter", async () => {
    await expect(
      prepareDraft(
        { model: "clinical-summary", text: "Synthetic input" },
        {
          generate: async () => ({
            model: "clinical-summary",
            draft: "Synthetic draft",
          }),
        },
      ),
    ).resolves.toEqual({ model: "clinical-summary", draft: "Synthetic draft" });
  });
});
