"use server";

import { createClient } from "@/lib/supabase/server";
import { inquirySchema } from "@/lib/validation";

type State = { status: "idle" | "success" | "error"; message: string };

export async function submitInquiry(
  _state: State,
  form: FormData,
): Promise<State> {
  const result = inquirySchema.safeParse(Object.fromEntries(form));
  if (!result.success)
    return {
      status: "error",
      message:
        "Enter your name, a valid email address and a message of 10–2,000 characters.",
    };

  const client = await createClient();
  if (!client)
    return {
      status: "error",
      message: "Submissions are unavailable in this environment.",
    };

  const { kind, name, email, message } = result.data;
  const { data, error } = await client.rpc("submit_inquiry", {
    p_kind: kind,
    p_name: name,
    p_email: email,
    p_message: message,
  });
  if (error || data !== true)
    return {
      status: "error",
      message: "Your request could not be submitted. Please try again later.",
    };

  return { status: "success", message: "Your request was received." };
}
