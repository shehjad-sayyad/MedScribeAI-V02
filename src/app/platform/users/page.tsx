import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requirePlatform } from "@/lib/supabase/require-platform";
import { Button } from "@/components/ui/button";

async function changeOperator(form: FormData) {
  "use server";
  const client = await requirePlatform();
  const account = z.uuid().parse(form.get("account"));
  const enabled =
    z.enum(["true", "false"]).parse(form.get("enabled")) === "true";
  const result = await client.rpc("platform_set_operator", {
    account,
    enabled,
  });
  redirect(`/platform/users?result=${result.error ? "failed" : "saved"}`);
}

async function changeAccountSession(form: FormData) {
  "use server";
  const client = await requirePlatform();
  const account = z.uuid().parse(form.get("account"));
  const operation = z
    .enum(["suspend", "reactivate", "revoke"])
    .parse(form.get("operation"));
  const result = await client.rpc("platform_change_account_session", {
    account,
    operation,
  });
  redirect(`/platform/users?result=${result.error ? "failed" : "saved"}`);
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; result?: string }>;
}) {
  const client = await requirePlatform();
  const query = await searchParams;
  const page = z.coerce
    .number()
    .int()
    .min(1)
    .max(334)
    .catch(1)
    .parse(query.page);
  const search =
    typeof query.q === "string" ? query.q.trim().slice(0, 100) : "";
  const [directory, caller] = await Promise.all([
    client.rpc("platform_user_directory", {
      search_text: search,
      page_offset: (page - 1) * 30,
    }),
    client.auth.getUser(),
  ]);
  if (directory.error) throw new Error("User directory could not be loaded");
  const rows = (directory.data ?? []) as {
    id: string;
    email: string;
    verified: boolean;
    operator: boolean;
  }[];
  const { data: accountStatus, error: statusError } = await client.rpc(
    "platform_account_status",
    { account_ids: rows.map((row) => row.id) },
  );
  if (statusError) throw new Error("Account status could not be loaded");
  const suspended = new Set(
    (accountStatus ?? [])
      .filter((row: { suspended: boolean }) => row.suspended)
      .map((row: { id: string }) => row.id),
  );
  return (
    <section className="space-y-4">
      <h1 className="text-3xl font-bold">Platform users</h1>
      <form className="flex flex-wrap items-end gap-2">
        <label className="text-sm">
          Find email
          <input name="q" className="field mt-1" defaultValue={search} />
        </label>
        <Button>Search</Button>
      </form>
      {query.result && (
        <p role="status">
          {query.result === "saved"
            ? "Platform account change saved."
            : "The change was denied or could not be saved."}
        </p>
      )}
      {!rows.length && <p>No users match this search.</p>}
      <ul className="divide-y divide-border rounded-xl border border-border bg-white">
        {rows.slice(0, 30).map((row) => (
          <li
            key={row.id}
            className="flex flex-wrap items-center justify-between gap-3 p-4"
          >
            <div className="min-w-0 break-all">
              <p className="font-medium">{row.email}</p>
              <p className="text-sm text-muted-foreground">
                {row.verified ? "Verified" : "Unverified"} ·{" "}
                {row.operator ? "Platform operator" : "Standard account"} ·{" "}
                {suspended.has(row.id) ? "Suspended" : "Active"}
              </p>
            </div>
            {!row.operator && row.id !== caller.data.user?.id && (
              <details>
                <summary className="cursor-pointer text-sm text-primary">
                  Account access
                </summary>
                <form
                  action={changeAccountSession}
                  className="mt-2 flex flex-wrap gap-2"
                >
                  <input type="hidden" name="account" value={row.id} />
                  <Button
                    variant="outline"
                    name="operation"
                    value={suspended.has(row.id) ? "reactivate" : "suspend"}
                  >
                    {suspended.has(row.id)
                      ? "Reactivate sign-in"
                      : "Suspend sign-in and revoke sessions"}
                  </Button>
                  {!suspended.has(row.id) && (
                    <Button variant="outline" name="operation" value="revoke">
                      Revoke all sessions
                    </Button>
                  )}
                </form>
              </details>
            )}
            {row.verified &&
              !suspended.has(row.id) &&
              row.id !== caller.data.user?.id && (
                <details>
                  <summary className="cursor-pointer text-sm text-primary">
                    {row.operator ? "Review removal" : "Review grant"}
                  </summary>
                  <form action={changeOperator} className="mt-2">
                    <input type="hidden" name="account" value={row.id} />
                    <input
                      type="hidden"
                      name="enabled"
                      value={String(!row.operator)}
                    />
                    <Button variant="outline">
                      {row.operator
                        ? "Remove platform access"
                        : "Grant platform access"}
                    </Button>
                  </form>
                </details>
              )}
          </li>
        ))}
      </ul>
      <nav aria-label="User pages" className="flex gap-3 text-primary">
        {page > 1 && (
          <Link href={`?q=${encodeURIComponent(search)}&page=${page - 1}`}>
            Previous
          </Link>
        )}
        {rows.length > 30 && (
          <Link href={`?q=${encodeURIComponent(search)}&page=${page + 1}`}>
            Next
          </Link>
        )}
      </nav>
    </section>
  );
}
