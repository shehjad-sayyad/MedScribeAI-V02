import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ flow: string }> },
) {
  const { flow } = await params;
  const code = new URL(request.url).searchParams.get("code");
  if (code && (flow === "signup" || flow === "recovery")) {
    const client = await createClient();
    if (client) {
      const { error } = await client.auth.exchangeCodeForSession(code);
      if (!error)
        redirect(flow === "recovery" ? "/reset-password" : "/workspace");
    }
  }
  redirect("/login?confirmation=failed");
}
