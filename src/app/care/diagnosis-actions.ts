"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export async function saveDiagnosis(form: FormData) {
  const branch = z.uuid().parse(form.get("branch"));
  const visit = z.uuid().parse(form.get("visit"));
  const client = await createClient();
  if (!client || !(await client.auth.getUser()).data.user) redirect("/login");
  const code = z
    .object({
      record: z.uuid(),
      revision: z.coerce.number().int().positive(),
      code: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z][0-9][0-9A-Z]([.][0-9A-Z]{1,4})?$/),
      description: z.string().trim().min(1).max(300),
      system: z.enum(["ICD-10", "ICD-10-CM"]),
      edition: z.string().trim().min(1).max(50),
      claim: z.uuid(),
      previous: z.union([z.literal(""), z.uuid()]),
      confirmed: z.literal("on"),
    })
    .safeParse(Object.fromEntries(form));
  const result = code.success
    ? await client.rpc("care_confirm_diagnosis", {
        record: code.data.record,
        expected_revision: code.data.revision,
        code_text: code.data.code,
        description_text: code.data.description,
        coding_system: code.data.system,
        edition: code.data.edition,
        claim: code.data.claim,
        previous: code.data.previous || null,
        confirmed: true,
      })
    : null;
  revalidatePath("/doctor");
  redirect(
    `/doctor?branch=${branch}&visit=${visit}&result=${result && !result.error ? "saved" : result?.error?.code === "40001" ? "stale" : "failed"}#clinical-coding`,
  );
}
