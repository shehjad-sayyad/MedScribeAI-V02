import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const parameters = z.object({
  token_hash: z.string().min(1).max(256),
  type: z.enum(["email", "recovery"]),
});

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const parsed = parameters.safeParse({
    token_hash: query.get("token_hash"),
    type: query.get("type"),
  });
  if (parsed.success) {
    const client = await createClient();
    if (client) {
      const { error } = await client.auth.verifyOtp(parsed.data);
      if (!error)
        redirect(
          parsed.data.type === "recovery" ? "/reset-password" : "/workspace",
        );
    }
  }
  redirect("/login?confirmation=failed");
}
