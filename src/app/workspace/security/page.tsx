import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountPanel } from "@/components/account-panel";
import { TotpForm } from "@/components/totp-form";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata = { title: "Account security", robots: { index: false } };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ platform?: string }>;
}) {
  const { platform } = await searchParams;
  const client = await createClient();
  if (!client) redirect("/login");
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) redirect("/login");
  const [factors, assurance] = await Promise.all([
    client.auth.mfa.listFactors(),
    client.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  const factor = factors.data?.totp[0];
  const verified = assurance.data?.currentLevel === "aal2";

  return (
    <AccountPanel
      title="Account security"
      description="Use a time-based authenticator to add a second verification step."
    >
      {factors.error || assurance.error ? (
        <p role="alert" className="mt-5 text-sm text-red-700">
          Security settings could not be loaded.
        </p>
      ) : verified ? (
        <p role="status" className="mt-5 text-sm text-emerald-800">
          This session has verified multi-factor authentication.
        </p>
      ) : (
        <TotpForm factorId={factor?.id} platform={platform === "1"} />
      )}
      {verified && platform === "1" && (
        <Link href="/platform/dashboard" className="button mt-5 mr-3">
          Continue to platform
        </Link>
      )}
      <Link
        href="/workspace"
        className="mt-5 inline-block text-sm text-primary underline"
      >
        Back to workspace
      </Link>
    </AccountPanel>
  );
}
