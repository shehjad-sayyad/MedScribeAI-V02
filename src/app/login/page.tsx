import Link from "next/link";
import { AccountPanel } from "@/components/account-panel";
import { AuthForm } from "@/components/auth-form";
import { getSupabaseConfig } from "@/lib/config";

export const metadata = { title: "Sign in", robots: { index: false } };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ updated?: string; confirmation?: string }>;
}) {
  const query = await searchParams;
  return (
    <AccountPanel
      title="Sign in"
      description="Access your MedScribeAI account."
    >
      {query.updated === "1" && (
        <p role="status" className="mt-4 text-sm text-emerald-800">
          Password updated. Sign in with your new password.
        </p>
      )}
      {query.confirmation === "failed" && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          The email link is invalid or expired.
        </p>
      )}
      {getSupabaseConfig() ? (
        <AuthForm mode="login" />
      ) : (
        <p className="mt-5 text-sm">
          Account services are unavailable in this environment.
        </p>
      )}
      <div className="mt-5 flex flex-wrap gap-4 text-sm text-primary">
        <Link className="underline" href="/forgot-password">
          Forgot password?
        </Link>
        <Link className="underline" href="/register">
          Create a patient account
        </Link>
      </div>
      {getSupabaseConfig() && (
        <details
          className="mt-5 rounded-lg border border-border p-3"
          open={query.confirmation === "failed" || undefined}
        >
          <summary className="cursor-pointer text-sm font-semibold text-primary">
            Resend verification email
          </summary>
          <AuthForm mode="resend" />
        </details>
      )}
    </AccountPanel>
  );
}
