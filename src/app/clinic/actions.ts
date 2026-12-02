"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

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
