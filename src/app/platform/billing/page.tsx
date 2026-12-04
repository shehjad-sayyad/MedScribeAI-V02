import { requirePlatform } from "@/lib/supabase/require-platform";

export default async function Page() {
  const client = await requirePlatform();
  const { data, error } = await client
    .from("clinic_billing_records")
    .select("id,reference,amount_minor,currency,status,organizations(name)")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error("Billing records could not be loaded");
  return (
    <section className="space-y-4">
      <h1 className="text-3xl font-bold">Billing records</h1>
      <p className="text-sm text-muted-foreground">
        Latest 100 manual clinic ledger entries.
      </p>
      {!data.length && <p>No billing records recorded.</p>}
      <ul className="divide-y divide-border rounded-xl border border-border bg-white">
        {data.map((row) => (
          <li key={row.id} className="p-4">
            <p className="font-semibold">{row.reference}</p>
            <p className="text-sm text-muted-foreground">
              {(row.organizations as unknown as { name: string } | null)
                ?.name ?? "Clinic"}{" "}
              · {row.currency} {row.amount_minor} minor units · {row.status}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
