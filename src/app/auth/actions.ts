"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { siteUrl } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";
import { credentialsSchema } from "@/lib/validation";

type State = { error?: string; message?: string };
const unavailable = {
  error: "Account services are unavailable in this environment.",
};
const loginSchema = z.object({
  email: credentialsSchema.shape.email,
  password: z.string().min(1).max(72),
});

export async function signIn(_state: State, form: FormData): Promise<State> {
  const credentials = loginSchema.safeParse(Object.fromEntries(form));
  if (!credentials.success)
    return { error: "Enter a valid email and password." };
  const client = await createClient();
  if (!client) return unavailable;
  const { error } = await client.auth.signInWithPassword(credentials.data);
  if (error)
    return {
      error:
        "Sign-in was unsuccessful. Check your credentials and email verification.",
    };
  redirect("/workspace");
}

export async function registerPatient(
  _state: State,
  form: FormData,
): Promise<State> {
  const credentials = credentialsSchema.safeParse(Object.fromEntries(form));
  if (!credentials.success)
    return {
      error:
        "Enter a valid email and a password of at least 12 characters and at most 72 bytes.",
    };
  const client = await createClient();
  if (!client) return unavailable;

  const { data, error } = await client.auth.signUp({
    ...credentials.data,
    options: {
      emailRedirectTo: new URL("/auth/callback/signup", siteUrl).href,
    },
  });
  if (error && error.code !== "user_already_exists")
    return {
      error: "Registration could not be completed. Please try again later.",
    };
  if (data.session) redirect("/workspace");
  return { message: "Check your email for account verification instructions." };
}

export async function resendVerification(
  _state: State,
  form: FormData,
): Promise<State> {
  const email = credentialsSchema.shape.email.safeParse(form.get("email"));
  if (!email.success) return { error: "Enter a valid email." };
  const client = await createClient();
  if (!client) return unavailable;
  await client.auth.resend({
    type: "signup",
    email: email.data,
    options: {
      emailRedirectTo: new URL("/auth/callback/signup", siteUrl).href,
    },
  });
  return {
    message:
      "If the account still needs verification, check your email for a new link. Use this browser to open it.",
  };
}

export async function requestPasswordReset(
  _state: State,
  form: FormData,
): Promise<State> {
  const email = credentialsSchema.shape.email.safeParse(form.get("email"));
  if (!email.success) return { error: "Enter a valid email." };
  const client = await createClient();
  if (!client) return unavailable;
  await client.auth.resetPasswordForEmail(email.data, {
    redirectTo: new URL("/auth/callback/recovery", siteUrl).href,
  });
  return {
    message:
      "If the address is registered, check your email for a password reset link.",
  };
}

export async function updatePassword(
  _state: State,
  form: FormData,
): Promise<State> {
  const password = credentialsSchema.shape.password.safeParse(
    form.get("password"),
  );
  if (!password.success)
    return { error: "Use at least 12 characters and at most 72 bytes." };
  const client = await createClient();
  if (!client) return unavailable;

  const { data } = await client.auth.getUser();
  if (!data.user) return { error: "Open a valid password reset link first." };
  const { error } = await client.auth.updateUser({ password: password.data });
  if (error)
    return {
      error:
        "The password could not be updated. Request a new link and try again.",
    };
  await client.auth.signOut({ scope: "global" });
  redirect("/login?updated=1");
}

export async function signOut() {
  const client = await createClient();
  if (client) {
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) redirect("/workspace?signout=failed");
  }
  redirect("/login");
}
