"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export async function requestOrganization(
  _state: { message?: string; error?: string },
  form: FormData,
): Promise<{ message?: string; error?: string }> {
  const name = z.string().trim().min(2).max(150).safeParse(form.get("name"));
  if (!name.success)
    return { error: "Enter an organization name of 2–150 characters." };
  const client = await createClient();
  const session = await client?.auth.getUser();
  if (!client || !session?.data.user)
    return { error: "Sign in to request an organization." };

  const { error } = await client
    .from("organization_requests")
    .insert({ organization_name: name.data });
  if (error?.code === "23505")
    return { error: "You already have a pending request." };
  if (error) return { error: "The request could not be submitted." };
  revalidatePath("/workspace");
  return { message: "Organization onboarding request submitted." };
}
