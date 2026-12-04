import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const requirePlatform = cache(async () => {
  const client = await createClient();
  if (!client) redirect("/login");
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) redirect("/login");

  const { data: operator } = await client.rpc("is_platform_operator");
  if (operator !== true) notFound();
  const { data: authorized } = await client.rpc(
    "can_review_organization_requests",
  );
  if (authorized !== true) redirect("/workspace/security?platform=1");
  return client;
});
