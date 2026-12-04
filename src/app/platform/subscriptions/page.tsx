import { ManualSubscriptionForm } from "@/components/manual-subscription-form";
import { requirePlatform } from "@/lib/supabase/require-platform";

export const metadata = { title: "Manual subscriptions" };

export default async function Page() {
  const client = await requirePlatform();
  const [organizations, plans, assignments] = await Promise.all([
    client.from("organizations").select("id, name").order("name").limit(1000),
    client
      .from("platform_plans")
      .select("id, name, active")
      .order("name")
      .limit(100),
    client
      .from("organization_subscriptions")
      .select("organization_id, plan_id, state, trial_ends_on")
      .order("assigned_at", { ascending: false })
      .limit(100),
  ]);
  const orgNames = new Map<string, string>(
    organizations.data?.map(({ id, name }) => [id, name]),
  );
  const planNames = new Map<string, string>(
    plans.data?.map(({ id, name }) => [id, name]),
  );
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">Subscriptions</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        Manage manual assignments and trials. This workspace takes no payments.
      </p>
      {organizations.error || plans.error ? (
        <p role="alert" className="mt-5 text-red-700">
          Assignment options could not be loaded.
        </p>
      ) : organizations.data?.length && plans.data?.length ? (
        <section className="mt-6 rounded-xl border border-border bg-white p-5">
          <h2 className="font-semibold">Assign a subscription</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Saving replaces the selected organization’s current assignment.
          </p>
          <ManualSubscriptionForm
            organizations={organizations.data}
            plans={plans.data}
          />
        </section>
      ) : (
        <p className="mt-5 text-muted-foreground">
          Add an organization and a plan before assigning a subscription.
        </p>
      )}
      <h2 className="mt-7 font-semibold">Recent assignments</h2>
      {assignments.error ? (
        <p role="alert" className="mt-3 text-red-700">
          Assignments could not be loaded.
        </p>
      ) : assignments.data?.length ? (
        <ul className="mt-3 divide-y divide-border rounded-xl border border-border bg-white">
          {assignments.data.map((row) => (
            <li key={row.organization_id} className="px-5 py-4">
              <p className="font-medium">
                {orgNames.get(row.organization_id) ?? row.organization_id}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {planNames.get(row.plan_id) ?? row.plan_id} · {row.state}
                {row.trial_ends_on && ` through ${row.trial_ends_on}`}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-muted-foreground">
          No subscriptions have been assigned.
        </p>
      )}
    </>
  );
}
