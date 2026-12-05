"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/config";

const uuid = z.uuid();
const field = (form: FormData, name: string) =>
  String(form.get(name) ?? "").trim();

export async function saveClinic(form: FormData) {
  const target = uuid.parse(form.get("organization"));
  const id = z.union([uuid, z.literal("")]).parse(field(form, "id")) || null;
  const section = z
    .enum(["organization", "branches", "departments"])
    .parse(form.get("section"));
  const label = z
    .string()
    .min(2)
    .max(section === "organization" ? 150 : 100)
    .parse(field(form, "label"));
  const client = await createClient();
  if (!client || !(await client.auth.getUser()).data.user) redirect("/login");

  const branch =
    z.union([uuid, z.literal("")]).parse(field(form, "branch")) || null;
  const enabled = form.get("active") === "on";
  const bounded = (name: string, max: number) =>
    z.string().max(max).parse(field(form, name));
  const result =
    section === "organization"
      ? await client.rpc("save_clinic_profile", {
          target,
          label,
          email: z
            .union([z.email(), z.literal("")])
            .parse(field(form, "email")),
          phone: bounded("phone", 50),
          brand: bounded("brand", 100),
          timezone_name: bounded("timezone", 100),
        })
      : section === "branches"
        ? await client.rpc("save_clinic_branch", {
            target,
            branch: id,
            label,
            street: bounded("address", 300),
            details: bounded("contact", 100),
            hours: bounded("hours", 300),
            enabled,
          })
        : await client.rpc("save_clinic_department", {
            target,
            department: id,
            branch,
            label,
            enabled,
          });

  const outcome =
    result.error?.code === "23514" && section === "branches"
      ? "limit"
      : result.error
        ? "failed"
        : "saved";
  revalidatePath("/clinic", "layout");
  redirect(`/clinic/${section}?organization=${target}&result=${outcome}`);
}

export async function manageClinicTeam(form: FormData) {
  const target = uuid.parse(form.get("organization"));
  const action = z
    .enum(["invite", "revoke", "role", "member"])
    .parse(form.get("action"));
  const section = z
    .enum(["invitations", "roles", "staff", "doctors", "schedules"])
    .parse(form.get("section"));
  const client = await createClient();
  if (!client || !(await client.auth.getUser()).data.user) redirect("/login");

  const optionalId = (key: string) =>
    z.union([uuid, z.literal("")]).parse(field(form, key)) || null;
  const bounded = (name: string, max: number) =>
    z.string().max(max).parse(field(form, name));
  let error: { code: string } | null;
  let savedWithoutMail = false;

  if (action === "invite") {
    const recipient = z.email().max(254).parse(field(form, "email"));
    ({ error } = await client.rpc("invite_clinic_staff", {
      target,
      recipient,
      selected_role: uuid.parse(form.get("role")),
      branch: optionalId("branch"),
    }));
    if (!error) {
      savedWithoutMail = !(await notifyClinicInvite(recipient));
    }
  } else if (action === "revoke") {
    ({ error } = await client.rpc("revoke_clinic_invitation", {
      target,
      invitation: uuid.parse(form.get("id")),
    }));
  } else if (action === "role") {
    ({ error } = await client.rpc("save_clinic_role", {
      target,
      selected_role: optionalId("id"),
      label: z.string().min(2).max(100).parse(field(form, "label")),
      grants: z.array(z.string().max(100)).max(100).parse(form.getAll("grant")),
    }));
  } else {
    ({ error } = await client.rpc("save_clinic_staff", {
      target,
      member: uuid.parse(form.get("id")),
      selected_role: uuid.parse(form.get("role")),
      branch: optionalId("branch"),
      department: optionalId("department"),
      label: bounded("label", 100),
      discipline: bounded("specialty", 100),
      hours: bounded("availability", 300),
      enabled: form.get("active") === "on",
    }));
  }

  const result =
    error?.code === "23505"
      ? "duplicate"
      : error
        ? "failed"
        : savedWithoutMail
          ? "invite-inbox"
          : "saved";
  revalidatePath("/clinic", "layout");
  redirect(`/clinic/${section}?organization=${target}&result=${result}`);
}

async function notifyClinicInvite(email: string) {
  if (process.env.CLINIC_LOCAL_MAILPIT !== "true") return false;
  try {
    const response = await fetch("http://127.0.0.1:54324/api/v1/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        From: { Email: "clinic@example.test", Name: "MedScribeAI" },
        To: [{ Email: email }],
        Subject: "MedScribeAI clinic invitation",
        Text: `Sign in using this verified email address to review your clinic invitation: ${new URL("/workspace", siteUrl).href}`,
      }),
      signal: AbortSignal.timeout(3000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function saveCosignPolicy(form: FormData) {
  const target = uuid.parse(form.get("organization"));
  const client = await createClient();
  if (!client || !(await client.auth.getUser()).data.user) redirect("/login");
  const { error } = await client.rpc("care_set_cosign_policy", {
    target,
    required: form.get("required") === "on",
  });
  revalidatePath("/clinic", "layout");
  redirect(
    `/clinic/settings?organization=${target}&result=${error ? "failed" : "saved"}`,
  );
}

export async function savePrescriptionLimit(form: FormData) {
  const target = uuid.parse(form.get("organization"));
  const client = await createClient();
  if (!client || !(await client.auth.getUser()).data.user) redirect("/login");
  const value = z.coerce
    .number()
    .int()
    .min(1)
    .max(5)
    .safeParse(form.get("limit"));
  const result = value.success
    ? await client.rpc("care_set_prescription_limit", {
        target,
        item_limit: value.data,
      })
    : null;
  revalidatePath("/clinic", "layout");
  redirect(
    `/clinic/settings?organization=${target}&result=${result && !result.error ? "saved" : "failed"}`,
  );
}
