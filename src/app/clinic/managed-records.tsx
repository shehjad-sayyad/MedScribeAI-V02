import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";

async function saveManagedRecord(form: FormData) {
  "use server";
  const client = await createClient();
  if (!client || !(await client.auth.getUser()).data.user) redirect("/login");
  const section = z.enum(["templates", "billing"]).parse(form.get("section"));
  const target = z.uuid().parse(form.get("organization"));
  const record = z.uuid().or(z.literal("")).parse(form.get("record")) || null;
  const label = z
    .string()
    .trim()
    .min(2)
    .max(section === "billing" ? 80 : 100)
    .parse(form.get("label"));
  const result =
    section === "templates"
      ? await client.rpc("save_clinical_template", {
          target,
          template: record,
          title: label,
          body: z.string().trim().min(2).max(3000).parse(form.get("guidance")),
          enabled: form.get("active") === "on",
        })
      : await client.rpc("save_clinic_billing_detail", {
          target,
          bill: record,
          label,
          amount: z.coerce
            .number()
            .int()
            .min(0)
            .max(1000000000)
            .parse(form.get("amount")),
          unit: z
            .enum(["INR", "USD", "EUR", "GBP"])
            .parse(form.get("currency")),
          state: z.enum(["open", "settled", "void"]).parse(form.get("status")),
          description: z
            .string()
            .max(500)
            .parse(form.get("description") ?? ""),
        });
  redirect(
    `/clinic/${section}?organization=${target}&result=${result.error ? "failed" : "saved"}`,
  );
}

type ManagedRow = {
  id: string;
  name?: string;
  guidance?: string;
  active?: boolean;
  reference?: string;
  service_description?: string;
  amount_minor?: number;
  currency?: string;
  status?: string;
};

export async function ManagedRecords({
  organization,
  section,
}: {
  organization: string;
  section: "templates" | "billing";
}) {
  const client = await createClient();
  if (!client) redirect("/login");
  const table =
    section === "templates" ? "clinical_templates" : "clinic_billing_records";
  const result = await client
    .from(table)
    .select(
      section === "templates"
        ? "id,name,guidance,active"
        : "id,reference,amount_minor,currency,status,service_description",
    )
    .eq("organization_id", organization)
    .order(section === "templates" ? "name" : "reference")
    .limit(100);
  if (result.error) throw new Error("Clinic records could not be loaded");
  const records = (result.data ?? []) as unknown as ManagedRow[];
  const balances =
    section === "billing"
      ? await client.rpc("clinic_outstanding_balances", {
          target: organization,
        })
      : null;
  if (balances?.error) throw new Error("Balances could not be loaded");
  return (
    <div className="space-y-4">
      {section === "billing" && (
        <p className="text-sm text-muted-foreground">
          Manual ledger for synthetic billing references. Settled and void
          records are read-only.
        </p>
      )}
      {balances && (
        <div className="rounded-xl border border-border bg-white p-4">
          <h2 className="font-semibold">Outstanding balances</h2>
          {balances.data?.length ? (
            <ul className="text-sm">
              {balances.data.map(
                (balance: { currency: string; amount_minor: number }) => (
                  <li key={balance.currency}>
                    {new Intl.NumberFormat("en", {
                      style: "currency",
                      currency: balance.currency,
                    }).format(balance.amount_minor / 100)}
                  </li>
                ),
              )}
            </ul>
          ) : (
            <p className="text-sm">No open balances.</p>
          )}
        </div>
      )}
      {[null, ...records].map((row) => (
        <form
          action={saveManagedRecord}
          key={row?.id ?? "new"}
          className="space-y-3 rounded-xl border border-border bg-white p-4"
        >
          <h2 className="font-semibold">
            {row?.name ||
              row?.reference ||
              (section === "templates" ? "New template" : "New billing record")}
          </h2>
          {section === "billing" && row && (
            <Link
              className="inline-block text-sm text-primary underline"
              href={`/clinic/invoice/${row.id}`}
            >
              Print billing record
            </Link>
          )}
          <input type="hidden" name="organization" value={organization} />
          <input type="hidden" name="section" value={section} />
          <input type="hidden" name="record" value={row?.id ?? ""} />
          {section === "billing" && row?.status && row.status !== "open" ? (
            <p>
              {row.amount_minor} minor units · {row.currency} · {row.status}
            </p>
          ) : (
            <>
              <label className="block text-sm">
                Name or reference
                <input
                  className="field mt-1"
                  name="label"
                  defaultValue={row?.name ?? row?.reference}
                  required
                  minLength={2}
                  maxLength={section === "billing" ? 80 : 100}
                />
              </label>
              {section === "templates" ? (
                <>
                  <label className="block text-sm">
                    Clinician guidance
                    <textarea
                      className="field mt-1"
                      name="guidance"
                      rows={4}
                      required
                      minLength={2}
                      maxLength={3000}
                      defaultValue={row?.guidance}
                    />
                  </label>
                  <label className="block text-sm">
                    <input
                      type="checkbox"
                      name="active"
                      defaultChecked={row?.active ?? true}
                    />{" "}
                    Active template
                  </label>
                </>
              ) : (
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="text-sm sm:col-span-3">
                    Service description
                    <input
                      className="field mt-1"
                      name="description"
                      maxLength={500}
                      defaultValue={row?.service_description}
                    />
                  </label>
                  <label className="text-sm">
                    Amount in minor units
                    <input
                      className="field mt-1"
                      name="amount"
                      type="number"
                      min={0}
                      max={1000000000}
                      required
                      defaultValue={row?.amount_minor}
                    />
                  </label>
                  <label className="text-sm">
                    Currency
                    <select
                      className="field mt-1"
                      name="currency"
                      defaultValue={row?.currency ?? "INR"}
                    >
                      {["INR", "USD", "EUR", "GBP"].map((value) => (
                        <option key={value}>{value}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-sm">
                    Status
                    <select
                      className="field mt-1"
                      name="status"
                      defaultValue={row?.status ?? "open"}
                    >
                      {["open", "settled", "void"].map((value) => (
                        <option key={value}>{value}</option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
              <Button>
                Save {section === "templates" ? "template" : "billing record"}
              </Button>
            </>
          )}
        </form>
      ))}
    </div>
  );
}
