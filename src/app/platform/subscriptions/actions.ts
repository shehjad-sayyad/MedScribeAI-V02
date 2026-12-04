"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePlatform } from "@/lib/supabase/require-platform";

const subscription = z.object({
  organization: z.uuid(),
  plan: z.uuid(),
  state: z.enum(["trial", "active", "ended"]),
  trialEnd: z.union([z.iso.date(), z.literal("")]),
});

export async function assignSubscription(
  _state: { error?: string; message?: string },
  form: FormData,
): Promise<{ error?: string; message?: string }> {
  const input = subscription.safeParse(Object.fromEntries(form));
  if (!input.success)
    return { error: "Choose an organization, plan and valid status." };
  const { organization, plan, state, trialEnd } = input.data;
  if ((state === "trial") !== Boolean(trialEnd))
    return { error: "Provide a trial end date only for a trial assignment." };

  const client = await requirePlatform();
  const { error, data } = await client.rpc("assign_manual_subscription", {
    target_organization: organization,
    target_plan: plan,
    subscription_state: state,
    trial_end: trialEnd || null,
  });
  if (error || data !== true)
    return {
      error:
        "The subscription could not be assigned. Verify the plan state and trial date.",
    };
  revalidatePath("/platform/subscriptions");
  return { message: "Manual subscription saved." };
}
