"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export async function decideReview(form: FormData) {
  const data = z
    .object({
      task: z.uuid(),
      expected: z.coerce.number().int().positive(),
      outcome: z.enum(["approved", "changes_requested"]),
      note: z.string().trim().max(2000),
    })
    .safeParse(Object.fromEntries(form));
  if (!data.success) redirect("/doctor/reviews?result=failed");

  const client = await createClient();
  if (!client || !(await client.auth.getUser()).data.user) redirect("/login");
  const { error } = await client.rpc("care_decide_cosign", data.data);
  revalidatePath("/doctor");
  revalidatePath("/doctor/reviews");
  redirect(`/doctor/reviews?result=${error ? "failed" : "saved"}`);
}
