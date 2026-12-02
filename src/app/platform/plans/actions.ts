"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePlatform } from "@/lib/supabase/require-platform";

const plan = z.object({
  code: z.string().regex(/^[a-z][a-z0-9_]{1,39}$/),
  name: z.string().trim().min(2).max(100),
  branches: z.coerce.number().int().min(1).max(1000),
  staff: z.coerce.number().int().min(1).max(100000),
  active: z.enum(["on"]).optional(),
});

export async function savePlan(
  _state: { error?: string; message?: string },
  form: FormData,
): Promise<{ error?: string; message?: string }> {
  const input = plan.safeParse(Object.fromEntries(form));
  if (!input.success)
    return { error: "Enter a valid plan code, name and limits." };
  const client = await requirePlatform();
  const { code, name, branches, staff, active } = input.data;
  const { error } = await client.rpc("save_platform_plan", {
    plan_code: code,
    plan_name: name,
    max_branches: branches,
    max_staff: staff,
    enabled: active === "on",
  });
  if (error) return { error: "The plan could not be saved." };
  revalidatePath("/platform/plans");
  revalidatePath("/platform/subscriptions");
  return { message: "Plan saved." };
}
