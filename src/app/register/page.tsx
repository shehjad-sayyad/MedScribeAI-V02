import Link from "next/link";
import { AccountPanel } from "@/components/account-panel";
import { AuthForm } from "@/components/auth-form";
import { getSupabaseConfig } from "@/lib/config";

export const metadata = { title: "Create a patient account" };
export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <AccountPanel
      title="Create a patient account"
      description="Register for the academic prototype. Use synthetic information in healthcare workflows."
    >
      {getSupabaseConfig() ? (
        <AuthForm mode="register" />
      ) : (
        <p className="mt-5 text-sm">
          Account services are unavailable in this environment.
        </p>
      )}
      <p className="mt-5 text-sm">
        For an organization evaluation,{" "}
        <Link className="text-primary underline" href="/demo">
          request a demo
        </Link>
        .
      </p>
    </AccountPanel>
  );
}
