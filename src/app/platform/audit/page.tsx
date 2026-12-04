import { requirePlatform } from "@/lib/supabase/require-platform";

export const metadata = { title: "Platform audit log" };

export default async function Page() {
  const client = await requirePlatform();
  const [onboarding, status, plans, access, sessions] = await Promise.all([
    client
      .from("platform_onboarding_audit")
      .select("id, request_id, actor_id, created_at, decision")
      .order("created_at", { ascending: false })
      .limit(50),
    client
      .from("platform_organization_status_audit")
      .select("id, organization_id, actor_id, created_at, next_status")
      .order("created_at", { ascending: false })
      .limit(50),
    client
      .from("platform_plan_audit")
      .select("id, organization_id, plan_id, actor_id, created_at, event")
      .order("created_at", { ascending: false })
      .limit(50),
    client
      .from("platform_access_audit")
      .select("id,actor_id,subject_id,granted,created_at")
      .order("created_at", { ascending: false })
      .limit(50),
    client
      .from("platform_session_audit")
      .select("id,actor_id,subject_id,action,created_at")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  const rows = [
    ...(onboarding.data ?? []).map((row) => ({
      ...row,
      outcome: `Onboarding ${row.decision}`,
      reference: row.request_id,
    })),
    ...(status.data ?? []).map((row) => ({
      ...row,
      outcome: `Organization ${row.next_status}`,
      reference: row.organization_id,
    })),
    ...(plans.data ?? []).map((row) => ({
      ...row,
      outcome:
        row.event === "plan_saved"
          ? "Plan saved"
          : "Manual subscription assigned",
      reference: row.organization_id ?? row.plan_id,
    })),
    ...(access.data ?? []).map((row) => ({
      ...row,
      id: `access-${row.id}`,
      outcome: row.granted
        ? "Platform access granted"
        : "Platform access removed",
      reference: row.subject_id,
    })),
    ...(sessions.data ?? []).map((row) => ({
      ...row,
      id: `session-${row.id}`,
      outcome:
        row.action === "revoke"
          ? "Sessions revoked"
          : row.action === "suspend"
            ? "Account suspended"
            : "Account reactivated",
      reference: row.subject_id,
    })),
  ]
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .slice(0, 50);

  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">Platform audit log</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Recent organization decisions, status changes, plan updates, manual
        assignments and platform access changes.
      </p>
      {onboarding.error ||
      status.error ||
      plans.error ||
      access.error ||
      sessions.error ? (
        <p role="alert" className="mt-5 text-red-700">
          Audit history could not be loaded.
        </p>
      ) : rows.length ? (
        <ul className="mt-5 divide-y divide-border rounded-xl border border-border bg-white">
          {rows.map((row) => (
            <li key={row.id} className="px-5 py-4">
              <div className="flex flex-wrap justify-between gap-2">
                <p className="font-medium">{row.outcome}</p>
                <time
                  className="text-sm text-muted-foreground"
                  dateTime={row.created_at}
                >
                  {new Date(row.created_at).toISOString()}
                </time>
              </div>
              <p className="mt-2 break-all text-xs text-muted-foreground">
                Reference {row.reference ?? "Unavailable"} · Operator{" "}
                {row.actor_id ?? "Removed"}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-5 text-muted-foreground">
          No platform activity has been recorded.
        </p>
      )}
    </>
  );
}
