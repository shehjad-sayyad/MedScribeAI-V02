"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

export async function selectPatientLanguage(form: FormData) {
  const value = z.enum(["en", "hi", "mr"]).safeParse(form.get("language"));
  if (value.success) {
    const jar = await cookies();
    jar.set("medscribe-patient-lang", value.data, {
      path: "/patient",
      httpOnly: true,
      sameSite: "lax",
      maxAge: 31536000,
    });
  }
  redirect("/patient");
}
