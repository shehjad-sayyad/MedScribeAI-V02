"use server";

import { draftTextFields } from "./draft-comparison";
import { prescriptionFields } from "@/lib/prescription-fields";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { consultationLanguage } from "@/lib/clinical-language";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const uuid = z.uuid();
const section = z.enum(["reception", "patient", "doctor"]);
function draftInput(form: FormData) {
  const text = (key: string, max: number) =>
    z
      .string()
      .trim()
      .max(max)
      .parse(form.get(key) ?? "");
  return {
    visit: uuid.parse(form.get("visit")),
    expected_revision: z.coerce
      .number()
      .int()
      .nonnegative()
      .parse(form.get("revision")),
    expected_version: z.coerce
      .number()
      .int()
      .nonnegative()
      .parse(form.get("version")),
    subjective_text: text("subjective", 10000),
    objective_text: text("objective", 10000),
    assessment_text: text("assessment", 10000),
    plan_text: text("plan", 10000),
    transcript_text: text("transcript", 20000),
    items: Array.from({ length: 5 }, (_, index) =>
      Object.fromEntries(
        prescriptionFields.map(([key, , max]) => [
          key,
          text(`${key}-${index}`, max),
        ]),
      ),
    ).filter((item) => Object.values(item).some(Boolean)),
  };
}

export async function saveDraftAutomatically(form: FormData) {
  const client = await createClient();
  if (!client || !(await client.auth.getUser()).data.user)
    return { status: "failed" as const };

  try {
    const { data, error } = await client
      .rpc("care_autosave_draft", draftInput(form))
      .single();
    if (error || !data) {
      return {
        status:
          error?.code === "40001" ? ("conflict" as const) : ("failed" as const),
      };
    }
    const saved = z
      .object({ revision: z.number().int().positive(), saved_at: z.string() })
      .parse(data);
    return {
      status: "saved" as const,
      revision: saved.revision,
      savedAt: saved.saved_at,
    };
  } catch (error) {
    if (error instanceof z.ZodError) return { status: "failed" as const };
    throw error;
  }
}

export async function loadDraftForComparison(
  visitId: unknown,
  version: unknown,
) {
  const input = z
    .object({ visitId: uuid, version: z.coerce.number().int().positive() })
    .safeParse({ visitId, version });
  if (!input.success) return null;
  const client = await createClient();
  if (!client || !(await client.auth.getUser()).data.user) return null;
  const { data, error } = await client
    .from("care_records")
    .select(
      "version,revision,status,subjective,objective,assessment,plan,transcript,medications,medication,dosage,frequency,duration,instructions",
    )
    .eq("visit_id", input.data.visitId)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (
    error ||
    !data ||
    data.status !== "draft" ||
    data.version !== input.data.version
  )
    return null;
  const medicines = Array.isArray(data.medications)
    ? data.medications
    : data.medication
      ? [data]
      : [];
  const fields: Record<string, string> = Object.fromEntries(
    draftTextFields.map(([name]) => [name, String(data[name] ?? "")]),
  );
  medicines.slice(0, 5).forEach((medicine, index) => {
    for (const [name] of prescriptionFields)
      fields[`${name}-${index}`] = String(medicine[name] ?? "");
  });
  return { revision: Number(data.revision), fields };
}

export async function saveCare(form: FormData) {
  const route = section.parse(form.get("route"));
  const client = await createClient();
  if (!client || !(await client.auth.getUser()).data.user) redirect("/login");
  const action = z
    .enum([
      "patient",
      "slot",
      "book",
      "transition",
      "intake",
      "interview",
      "record",
      "advance",
      "cosign-submit",
      "cosign-reassign",
      "evidence",
      "consultation-language",
      "vitals",
      "visit-history",
      "transcript-segment",
      "patient-registry",
    ])
    .parse(form.get("action"));
  const id = (key: string) => uuid.parse(form.get(key));
  const optional = (key: string) => {
    const value = form.get(key);
    return value ? uuid.parse(value) : null;
  };
  const text = (key: string, max: number) =>
    z
      .string()
      .trim()
      .max(max)
      .parse(form.get(key) ?? "");
  const branch = optional("location");
  const visit = optional("visit");
  const search = new URLSearchParams();
  if (branch) search.set("branch", branch);
  if (visit && (route === "patient" || route === "doctor"))
    search.set("visit", visit);

  let code: string | undefined;
  try {
    const rpc = await (async () => {
      switch (action) {
        case "transcript-segment": {
          const elapsed = form.get("elapsed");
          return client.rpc("care_save_transcript_segment", {
            visit: id("visit"),
            segment_position: z.coerce
              .number()
              .int()
              .min(1)
              .max(100)
              .parse(form.get("position")),
            expected_revision: z.coerce
              .number()
              .int()
              .nonnegative()
              .parse(form.get("segment-revision")),
            speaker_label: z
              .enum(["clinician", "patient", "interpreter", "other", "unknown"])
              .parse(form.get("speaker")),
            elapsed:
              elapsed === ""
                ? null
                : z.coerce.number().int().min(0).max(86400).parse(elapsed),
            original: z
              .string()
              .max(2000)
              .parse(form.get("original") ?? ""),
            correction: z
              .string()
              .max(2000)
              .parse(form.get("correction") ?? ""),
          });
        }
        case "patient":
          return client.rpc("care_register_patient", {
            target: id("organization"),
            branch: id("location"),
            patient: optional("patient"),
            label: z.string().min(2).parse(text("name", 120)),
            address: z.email().parse(text("email", 254)),
            contact: text("phone", 60),
            emergency: text("emergency", 120),
          });
        case "slot": {
          const time = (key: string) => {
            const value = z
              .string()
              .regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/)
              .parse(text(key, 16));
            return new Date(value + ":00Z").toISOString();
          };
          return client.rpc("care_create_slot", {
            target: id("organization"),
            branch: id("location"),
            doctor: id("doctor"),
            start_time: time("start"),
            end_time: time("end"),
          });
        }
        case "book":
          return client.rpc("care_book_visit", {
            patient: id("patient"),
            slot: id("slot"),
            replace_visit: optional("replace"),
          });
        case "transition":
          return client.rpc("care_change_visit", {
            visit: id("visit"),
            next_status: z
              .enum([
                "waiting",
                "called",
                "cancelled",
                "no_show",
                "in_consultation",
                "completed",
              ])
              .parse(form.get("next")),
          });
        case "interview":
          return client.rpc("care_save_interview", {
            visit: id("visit"),
            bank: z.coerce.number().int().positive().parse(form.get("bank")),
            previous: z.coerce
              .number()
              .int()
              .nonnegative()
              .parse(form.get("previous")),
            responses: z
              .record(z.string(), z.string())
              .parse(JSON.parse(text("answers", 5000))),
            reason: text("override", 500) || null,
          });
        case "intake":
          return client.rpc("care_save_intake", {
            visit: id("visit"),
            complaint_text: text("complaint", 2000),
            symptoms_text: text("symptoms", 4000),
            duration_text: text("duration", 120),
            severity_value: z.coerce
              .number()
              .int()
              .min(0)
              .max(10)
              .parse(form.get("severity")),
            medications_text: text("medications", 4000),
            allergies_text: text("allergies", 4000),
            history_text: text("history", 4000),
            consent: form.get("consent") === "on",
          });
        case "record":
          return client.rpc("care_save_record_revision", draftInput(form));
        case "patient-registry":
          return client.rpc("care_save_patient_registry", {
            visit: id("visit"),
            item_kind: z
              .enum(["medication", "allergy"])
              .parse(form.get("kind")),
            item_substance: z.string().min(1).parse(text("substance", 200)),
            item_state: z
              .enum([
                "current",
                "previous",
                "uncertain",
                "reported",
                "confirmed",
                "ruled_out",
              ])
              .parse(form.get("state")),
            item_details: text("details", 1000),
            item_severity:
              z
                .enum(["", "mild", "moderate", "severe", "unknown"])
                .parse(text("severity", 10)) || null,
            item_source: z
              .enum(["patient_report", "existing_record", "clinician"])
              .parse(form.get("source")),
            previous: optional("previous"),
          });
        case "visit-history":
          return client.rpc("care_save_visit_history", {
            visit: id("visit"),
            item_category: z
              .enum([
                "chief_complaint",
                "symptom",
                "symptom_duration",
                "negative_finding",
                "chronic_condition",
                "previous_illness",
                "surgical_history",
                "family_history",
                "social_history",
                "observation",
              ])
              .parse(form.get("category")),
            item_status: z
              .enum(["documented", "unknown", "uncertain", "not_documented"])
              .parse(form.get("entry_status")),
            item_details: text("details", 2000),
            item_source: z
              .enum(["clinician", "patient_report", "existing_record"])
              .parse(form.get("source")),
            previous: optional("previous"),
          });
        case "vitals": {
          const value = (name: string, min: number, max: number, step = 1) => {
            const raw = form.get(name);
            if (raw === null || raw === "") return null;
            return z.coerce
              .number()
              .min(min)
              .max(max)
              .multipleOf(step)
              .parse(raw);
          };
          return client.rpc("care_record_extended_vitals", {
            visit: id("visit"),
            systolic: value("systolic_mmhg", 1, 400),
            diastolic: value("diastolic_mmhg", 1, 400),
            pulse: value("pulse_bpm", 1, 400),
            temperature: value("temperature_c", 1, 80, 0.1),
            oxygen: value("oxygen_percent", 0, 100),
            breaths: value("respiratory_rate", 1, 300),
            height: value("height_cm", 20, 300, 0.1),
            weight: value("weight_kg", 0.1, 700, 0.1),
            source: z
              .enum([
                "clinician_measured",
                "patient_report",
                "existing_record",
                "not_documented",
              ])
              .parse(form.get("measurement_source")),
            previous: optional("previous"),
          });
        }
        case "consultation-language":
          return client.rpc("care_set_consultation_language", {
            visit: id("visit"),
            selected_language: consultationLanguage.parse(form.get("language")),
          });
        case "evidence":
          return client.rpc("care_review_evidence", {
            record: id("record"),
            expected_revision: z.coerce
              .number()
              .int()
              .positive()
              .parse(form.get("revision")),
            soap_section: z
              .enum(["subjective", "objective", "assessment", "plan"])
              .parse(form.get("section")),
            source: z
              .enum([
                "complaint",
                "symptoms",
                "history",
                "allergies",
                "medications",
                "transcript",
                "none",
              ])
              .parse(form.get("source")),
            state: z
              .enum([
                "supported",
                "unsupported",
                "contradictory",
                "uncertain",
                "not_yet_verified",
              ])
              .parse(form.get("decision")),
            note: text("explanation", 1000),
          });
        case "cosign-reassign":
          return client.rpc("care_reassign_cosign", {
            record: id("record"),
            expected: z.coerce
              .number()
              .int()
              .positive()
              .parse(form.get("revision")),
            prior: id("prior"),
            replacement: id("reviewer"),
            reason: z.string().min(3).parse(text("reason", 500)),
          });
        case "cosign-submit":
          return client.rpc("care_submit_cosign", {
            record: id("record"),
            expected: z.coerce
              .number()
              .int()
              .positive()
              .parse(form.get("revision")),
            reviewer: id("reviewer"),
          });
        case "advance":
          return client.rpc("care_advance_record_revision", {
            record_id: id("record"),
            expected_revision: z.coerce
              .number()
              .int()
              .positive()
              .parse(form.get("revision")),
            next_status: z
              .enum(["in_review", "approved", "released"])
              .parse(form.get("next")),
          });
      }
    })();
    code =
      rpc.error?.message ===
      "Resolve registered claims against the current draft before review"
        ? "claim-review"
        : rpc.error?.code;
  } catch (error) {
    if (!(
      error instanceof z.ZodError ||
      error instanceof RangeError ||
      error instanceof SyntaxError
    ))
      throw error;
    code = "validation";
  }
  search.set(
    "result",
    code === "claim-review"
      ? "claim-review"
      : code === "40001"
        ? "stale"
        : code === "23505"
          ? "conflict"
          : code === "23514"
            ? action === "evidence"
              ? "evidence"
              : action === "record" || action === "advance"
                ? "clinical"
                : "unavailable"
            : code
              ? "failed"
              : "saved",
  );
  revalidatePath(`/${route}`);
  redirect(`/${route}?${search.toString()}`);
}
