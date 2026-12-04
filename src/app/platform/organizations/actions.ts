"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const decisionSchema = z.object({
  requestId: z.uuid(),
  decision: z.enum(["approve", "decline"]),
});

export async function reviewOrganization(
  _state: { error?: string; message?: string },
  form: FormData,
): Promise<{ error?: string; message?: string }> {
  const input = decisionSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "Choose a valid review decision." };
  const client = await createClient();
  const user = await client?.auth.getUser();
  if (!client || !user?.data.user)
    return { error: "Sign in to review requests." };
  const { data, error } = await client.rpc("review_organization_request", {
    target_request: input.data.requestId,
    approved: input.data.decision === "approve",
  });
  if (error)
    return {
      error:
        "The request could not be reviewed. Check your platform access and MFA verification.",
    };
  if (!data)
    return {
      error: "The request has already been reviewed or is unavailable.",
    };

  revalidatePath("/platform/organizations");
  return { message: "Review recorded." };
}
