import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { transferPatientIdentity } from "./actions";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ result?: string }>;
}) {
  const client = await createClient();
  if (!client || !(await client.auth.getUser()).data.user) redirect("/login");
  const [current, inbox, query] = await Promise.all([
    client.rpc("care_portal_locations"),
    client.rpc("care_identity_transfer_inbox"),
    searchParams,
  ]);
  if (current.error || inbox.error)
    throw new Error("Patient account links are unavailable");
  return (
    <section className="wrap space-y-5 py-10">
      <Link href="/patient" className="text-primary underline">
        Patient portal
      </Link>
      <h1 className="text-3xl font-bold">Patient account links</h1>
      <p>
        Request a transfer to another verified account. The recipient has 30
        minutes to accept. Acceptance removes access from the previous account.
      </p>
      {query.result && (
        <p role="status">
          {query.result === "saved"
            ? "Account link request updated."
            : "The request could not be completed."}
        </p>
      )}
      {current.data?.map((item: { patient_id: string; clinic: string }) => (
        <form
          key={item.patient_id}
          action={transferPatientIdentity}
          className="space-y-3 rounded-lg border border-border bg-white p-4"
        >
          <h2 className="font-semibold">{item.clinic}</h2>
          <input type="hidden" name="patient" value={item.patient_id} />
          <label className="block">
            New verified email
            <input
              className="field mt-1"
              type="email"
              name="destination"
              maxLength={254}
            />
          </label>
          <div className="flex flex-wrap gap-3">
            <Button name="operation" value="request">
              Request transfer
            </Button>
            <Button name="operation" value="cancel" variant="outline">
              Cancel pending transfer
            </Button>
          </div>
        </form>
      ))}
      {inbox.data?.map((item: { patient_id: string; clinic: string }) => (
        <form
          key={item.patient_id}
          action={transferPatientIdentity}
          className="space-y-3 rounded-lg border border-border bg-white p-4"
        >
          <h2 className="font-semibold">Transfer request from {item.clinic}</h2>
          <input type="hidden" name="patient" value={item.patient_id} />
          <Button name="operation" value="accept">
            Accept patient account transfer
          </Button>
        </form>
      ))}
    </section>
  );
}
