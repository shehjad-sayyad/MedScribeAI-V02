import { describe, expect, it } from "vitest";
import { credentialsSchema, inquirySchema } from "./validation";

describe("public input validation", () => {
  it("validates a synthetic demo request", () => {
    expect(
      inquirySchema.parse({
        kind: "demo",
        name: "  Example User ",
        email: "demo@example.com",
        message: "Request a synthetic walkthrough.",
      }).name,
    ).toBe("Example User");
  });
  it("rejects unsupported submission types", () => {
    expect(
      inquirySchema.safeParse({
        kind: "admin",
        name: "Example User",
        email: "demo@example.com",
        message: "Request a demonstration",
      }).success,
    ).toBe(false);
  });
  it("rejects passwords exceeding the Auth byte limit", () => {
    expect(
      credentialsSchema.safeParse({
        email: "demo@example.com",
        password: "✓".repeat(25),
      }).success,
    ).toBe(false);
  });
});
