"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export async function markNotificationRead(form: FormData) {
  const id = z.uuid().parse(form.get("id"));
  const client = await createClient();
  if (!client || !(await client.auth.getUser()).data.user) redirect("/login");
  const { error } = await client.rpc("care_read_notification", { note: id });
  if (error) redirect("/workspace/notifications?result=failed");
  revalidatePath("/workspace/notifications");
}

export async function saveNotificationPreferences(form: FormData) {
  const client = await createClient();
  if (!client || !(await client.auth.getUser()).data.user) redirect("/login");
  const { error } = await client.rpc("save_notification_preferences", {
    appointment_updates_enabled: form.get("appointments") === "on",
  });
  revalidatePath("/workspace/notifications");
  redirect(
    `/workspace/notifications?result=${error ? "failed" : "preferences"}`,
  );
}
