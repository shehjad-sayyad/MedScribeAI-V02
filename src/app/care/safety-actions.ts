"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { safetyCategories } from "./safety-categories";

export async function saveSafetyReview(form: FormData) {
  const branch = z.uuid().parse(form.get("branch"));
  const visit = z.uuid().parse(form.get("visit"));
  const client = await createClient();
  if (!client || !(await client.auth.getUser()).data.user) redirect("/login");
  const review = z
    .object({
      record: z.uuid(),
      revision: z.coerce.number().int().positive(),
      category: z.enum(Object.keys(safetyCategories)),
      status: z.enum(["needs_followup", "resolved", "not_applicable"]),
      source: z.string().trim().min(1).max(200),
      explanation: z.string().trim().min(1).max(1200),
      claim: z.union([z.literal(""), z.uuid()]),
      resolution: z.string().trim().max(1200),
      acknowledged: z.literal("on"),
    })
    .refine(
      (value) => value.status !== "resolved" || value.resolution.length > 0,
    )
    .safeParse(Object.fromEntries(form));
  const result = review.success
    ? await client.rpc("care_save_safety_review", {
        record: review.data.record,
        expected_revision: review.data.revision,
        review_category: review.data.category,
        review_status: review.data.status,
        source_label: review.data.source,
        explanation_text: review.data.explanation,
        claim: review.data.claim || null,
        resolution_text: review.data.resolution,
        acknowledged: true,
      })
    : null;
  revalidatePath("/doctor");
  redirect(
    `/doctor?branch=${branch}&visit=${visit}&result=${result && !result.error ? "saved" : result?.error?.code === "40001" ? "stale" : "failed"}#clinical-safety`,
  );
}
