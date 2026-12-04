"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePlatform } from "@/lib/supabase/require-platform";

const formSchema = z.object({
  organizationId: z.uuid(),
  next: z.enum(["active", "suspended"]),
});

export async function setStatus(
  _state: { error?: string; message?: string },
  form: FormData,
): Promise<{ error?: string; message?: string }> {
  const input = formSchema.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "Choose a valid status." };

  const client = await requirePlatform();
  const { data, error } = await client.rpc("set_platform_organization_status", {
    target_organization: input.data.organizationId,
    new_status: input.data.next,
  });
  if (error || !data)
    return { error: "The status could not be changed. Refresh and try again." };

  revalidatePath("/platform");
  revalidatePath(`/platform/organizations/${input.data.organizationId}`);
  return { message: "Organization status updated." };
}

export async function setClinicWorkspace(form: FormData) {
  const id = z.uuid().parse(form.get("organization"));
  const client = await requirePlatform();
  const { error } = await client.rpc("set_clinic_workspace_enabled", {
    target: id,
    enabled: form.get("enabled") === "on",
  });
  if (error) throw new Error("The clinic feature setting could not be saved");
  revalidatePath(`/platform/organizations/${id}`);
  revalidatePath("/clinic", "layout");
}
