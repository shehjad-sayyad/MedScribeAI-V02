import Link from "next/link";
import { AccountPanel } from "@/components/account-panel";
import { AuthForm } from "@/components/auth-form";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata = { title: "Reset password", robots: { index: false } };

export default async function Page() {
  const client = await createClient();
  const result = client && (await client.auth.getUser());
  return (
    <AccountPanel
      title="Set a new password"
      description="Choose a unique password of at least 12 characters."
    >
      {result?.data.user ? (
        <AuthForm mode="reset" />
      ) : (
        <Link
          className="mt-5 inline-block text-sm text-primary underline"
          href="/forgot-password"
        >
          Request a password reset link
        </Link>
      )}
    </AccountPanel>
  );
}
