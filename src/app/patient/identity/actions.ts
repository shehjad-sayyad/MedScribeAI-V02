"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export async function transferPatientIdentity(form: FormData) {
  const client = await createClient();
  if (!client || !(await client.auth.getUser()).data.user) redirect("/login");
  const patient = z.uuid().safeParse(form.get("patient"));
  const action = z
    .enum(["request", "accept", "cancel"])
    .safeParse(form.get("operation"));
  if (!patient.success || !action.success)
    redirect("/patient/identity?result=failed");
  const email = z.email().max(254).safeParse(form.get("destination"));
  const result =
    action.data === "request" && email.success
      ? await client.rpc("care_request_identity_transfer", {
          patient: patient.data,
          destination: email.data,
        })
      : action.data !== "request"
        ? await client.rpc("care_finish_identity_transfer", {
            patient: patient.data,
            accept: action.data === "accept",
          })
        : null;
  redirect(
    result && !result.error
      ? "/patient/identity?result=saved"
      : "/patient/identity?result=failed",
  );
}
