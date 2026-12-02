"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

type Enrollment = { error?: string; factorId?: string; secret?: string };
type Verification = { error?: string };
const unavailable = { error: "Sign in to manage account security." };

export async function enrollTotp(): Promise<Enrollment> {
  const client = await createClient();
  const identity = await client?.auth.getUser();
  if (!client || !identity?.data.user) return unavailable;

  const { data: factors, error: listingError } =
    await client.auth.mfa.listFactors();
  if (listingError)
    return { error: "Authenticator settings could not be loaded." };
  if (factors.totp.length > 0)
    return { error: "An authenticator is already registered." };

  for (const factor of factors.all) {
    if (factor.factor_type === "totp" && factor.status === "unverified") {
      const { error } = await client.auth.mfa.unenroll({ factorId: factor.id });
      if (error)
        return { error: "The previous enrollment could not be cleared." };
    }
  }

  const { data, error } = await client.auth.mfa.enroll({
    factorType: "totp",
    issuer: "MedScribeAI",
    friendlyName: "Authenticator",
  });
  if (error) return { error: "Authenticator setup is unavailable." };
  return { factorId: data.id, secret: data.totp.secret };
}

export async function verifyTotp(
  _state: Verification,
  form: FormData,
): Promise<Verification> {
  const input = z
    .object({ factorId: z.uuid(), code: z.string().regex(/^\d{6}$/) })
    .safeParse(Object.fromEntries(form));
  if (!input.success)
    return { error: "Enter the six-digit code from your authenticator." };

  const client = await createClient();
  const identity = await client?.auth.getUser();
  if (!client || !identity?.data.user) return unavailable;
  const { error } = await client.auth.mfa.challengeAndVerify(input.data);
  if (error)
    return {
      error: "The authenticator code could not be verified. Try a new code.",
    };
  redirect(
    form.get("platform") === "1"
      ? "/workspace/security?platform=1"
      : "/workspace/security",
  );
}
