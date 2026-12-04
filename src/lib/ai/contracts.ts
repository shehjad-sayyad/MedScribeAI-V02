import { z } from "zod";

export const modelRegistry = [
  { id: "clinical-summary", capability: "draft-summary" },
] as const;

export const providerRequest = z
  .object({
    model: z.literal("clinical-summary"),
    text: z.string().trim().min(1).max(20_000),
  })
  .strict();

const providerResponse = z
  .object({
    model: z.literal("clinical-summary"),
    draft: z.string().trim().min(1).max(20_000),
  })
  .strict();

type Provider = {
  generate(
    input: z.infer<typeof providerRequest>,
    signal: AbortSignal,
  ): Promise<unknown>;
};

export const providerHealth = {
  status: "disabled",
  configured: false,
} as const;

export function validateProviderResponse(value: unknown) {
  return providerResponse.parse(value);
}

export async function prepareDraft(input: unknown, provider?: Provider) {
  if (!provider) throw new Error("AI provider is disabled.");
  const request = providerRequest.parse(input);
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error("AI provider timed out."));
      }, 5000);
    });
    const result = await Promise.race([
      provider.generate(request, controller.signal),
      timeout,
    ]);
    return validateProviderResponse(result);
  } finally {
    clearTimeout(timer);
  }
}
