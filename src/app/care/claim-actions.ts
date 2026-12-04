"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export async function saveClaim(form: FormData) {
  const uuid = z.uuid();
  const branch = uuid.parse(form.get("branch"));
  const visit = uuid.parse(form.get("visit"));
  const revision = z.coerce
    .number()
    .int()
    .positive()
    .parse(form.get("revision"));
  const client = await createClient();
  if (!client || !(await client.auth.getUser()).data.user) redirect("/login");
  const text = (key: string, max: number) =>
    z
      .string()
      .trim()
      .max(max)
      .parse(form.get(key) ?? "");
  const integer = (key: string) =>
    form.get(key)
      ? z.coerce.number().int().positive().max(20000).parse(form.get(key))
      : null;
  let status = "failed";
  try {
    const claim = form.get("claim");
    const result = claim
      ? await client.rpc("care_decide_claim", {
          claim: uuid.parse(claim),
          expected_revision: revision,
          state: z
            .enum([
              "supported",
              "unsupported",
              "contradictory",
              "uncertain",
              "corrected",
            ])
            .parse(form.get("decision")),
          kind:
            z
              .enum([
                "",
                "intake",
                "transcript",
                "document",
                "segment",
                "audio",
              ])
              .parse(form.get("kind")) || null,
          locator:
            (form.get("kind") === "segment"
              ? text("segment", 500)
              : form.get("kind") === "audio"
                ? text("recording", 500)
                : text("locator", 500)) || null,
          start_at:
            form.get("kind") === "audio" && text("seconds", 5)
              ? z.coerce
                  .number()
                  .int()
                  .min(0)
                  .max(86400)
                  .parse(form.get("seconds"))
              : integer("start"),
          span_size: integer("length"),
          page_number: integer("page"),
          correction_text: text("correction", 1000) || null,
          explanation: text("note", 1000),
        })
      : await client.rpc("care_register_claim", {
          record: uuid.parse(form.get("record")),
          expected_revision: revision,
          soap_section: z
            .enum(["subjective", "objective", "assessment", "plan"])
            .parse(form.get("section")),
          excerpt: text("excerpt", 1000),
        });
    status = !result.error
      ? "saved"
      : result.error.code === "40001"
        ? "stale"
        : "claim";
  } catch (error) {
    if (!(error instanceof z.ZodError)) throw error;
    status = "claim";
  }
  revalidatePath("/doctor");
  redirect(
    `/doctor?branch=${branch}&visit=${visit}&result=${status}#clinical-claims`,
  );
}
