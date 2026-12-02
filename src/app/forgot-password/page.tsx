import { AccountPanel } from "@/components/account-panel";
import { AuthForm } from "@/components/auth-form";
import { getSupabaseConfig } from "@/lib/config";

export const metadata = { title: "Forgot password", robots: { index: false } };
export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <AccountPanel
      title="Forgot password"
      description="Enter the email address for your account."
    >
      {getSupabaseConfig() ? (
        <AuthForm mode="resetRequest" />
      ) : (
        <p className="mt-5 text-sm">
          Account services are unavailable in this environment.
        </p>
      )}
    </AccountPanel>
  );
}
