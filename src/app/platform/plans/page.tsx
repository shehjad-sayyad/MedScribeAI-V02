import {
  PlatformPlanForm,
  type PlanRow,
} from "@/components/platform-plan-form";
import { requirePlatform } from "@/lib/supabase/require-platform";

export const metadata = { title: "Platform plans" };

export default async function Page() {
  const client = await requirePlatform();
  const { data, error } = await client
    .from("platform_plans")
    .select("id, code, name, branch_limit, staff_limit, active")
    .order("name")
    .limit(100);
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">Plans</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        Configure plan limits and availability. Branch and staffing workflows
        will apply these limits when those modules are available.
      </p>
      <section className="mt-6 rounded-xl border border-border bg-white p-5">
        <h2 className="font-semibold">Add or update a plan</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Saving an existing plan code updates that plan.
        </p>
        <PlatformPlanForm />
      </section>
      {error ? (
        <p role="alert" className="mt-5 text-red-700">
          Plans could not be loaded.
        </p>
      ) : data?.length ? (
        <ul className="mt-6 grid gap-3">
          {(data as PlanRow[]).map((plan) => (
            <li
              key={plan.id}
              className="rounded-xl border border-border bg-white p-5"
            >
              <details>
                <summary className="cursor-pointer font-semibold">
                  {plan.name} · {plan.active ? "Available" : "Inactive"}
                </summary>
                <PlatformPlanForm key={JSON.stringify(plan)} plan={plan} />
              </details>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-5 text-muted-foreground">
          No plans have been configured.
        </p>
      )}
    </>
  );
}
