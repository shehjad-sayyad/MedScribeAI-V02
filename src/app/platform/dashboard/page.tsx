import { requirePlatform } from "@/lib/supabase/require-platform";

export default async function Page() {
  const client = await requirePlatform();
  const [total, active, pending, activity] = await Promise.all([
    client.from("organizations").select("id", { count: "exact", head: true }),
    client
      .from("organizations")
      .select("id", { count: "exact", head: true })
      .eq("status", "active"),
    client
      .from("organization_requests")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending"),
    client.rpc("care_platform_activity").maybeSingle(),
  ]);
  const monthly = activity.data as {
    bookings: number;
    completed: number;
    released: number;
  } | null;
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">Platform dashboard</h1>
      <dl className="mt-6 grid gap-3 sm:grid-cols-3">
        {[
          ["Organizations", total.count],
          ["Active organizations", active.count],
          ["Pending onboarding", pending.count],
          ["Bookings (30 days)", monthly?.bookings],
          ["Completed visits (30 days)", monthly?.completed],
          ["Released records (30 days)", monthly?.released],
        ].map(([label, value]) => (
          <div
            className="rounded-xl border border-border bg-white p-5"
            key={label}
          >
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="mt-2 text-2xl font-semibold">
              {value ?? "Unavailable"}
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}
