import Link from "next/link";
import { redirect } from "next/navigation";
import { signOut } from "@/app/auth/actions";
import { OrganizationRequest } from "@/components/organization-request";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata = { title: "Workspace", robots: { index: false } };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ signout?: string }>;
}) {
  const client = await createClient();
  if (!client) redirect("/login");
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) redirect("/login");

  const [{ data, error }, requests, operator] = await Promise.all([
    client.rpc("my_organization_memberships"),
    client
      .from("organization_requests")
      .select("id, organization_name, status")
      .eq("requester_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20),
    client.rpc("is_platform_operator"),
  ]);
  const query = await searchParams;

  return (
    <section className="wrap min-h-[60vh] py-12">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Account workspace
          </h1>
          <p className="mt-2 text-muted-foreground">{user.email}</p>
        </div>
        <Link
          href="/workspace/security"
          className="text-sm font-medium text-primary underline"
        >
          Account security
        </Link>
        {operator.data === true && (
          <Link
            href="/platform/dashboard"
            className="text-sm font-medium text-primary underline"
          >
            Platform onboarding
          </Link>
        )}
        <form action={signOut}>
          <Button variant="outline">Sign out</Button>
        </form>
      </div>
      {query.signout === "failed" && (
        <p role="alert" className="mt-4 text-red-700">
          Sign-out could not be completed. Try again.
        </p>
      )}
      <div className="mt-8 rounded-xl border border-border bg-white p-6">
        <h2 className="text-lg font-bold">Organization memberships</h2>
        {error ? (
          <p role="alert" className="mt-3 text-sm text-red-700">
            Memberships could not be loaded.
          </p>
        ) : data?.length ? (
          <ul className="mt-3 space-y-2">
            {data.map(
              (membership: {
                organization_id: string;
                organization_name: string;
                role_name: string;
              }) => (
                <li key={membership.organization_id}>
                  {membership.organization_name} · {membership.role_name}
                  {membership.role_name === "CLINIC_ADMIN" && (
                    <Link
                      className="ml-3 text-sm text-primary underline"
                      href={`/clinic/dashboard?organization=${membership.organization_id}`}
                    >
                      Open clinic workspace
                    </Link>
                  )}
                </li>
              ),
            )}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            No active organization memberships.
          </p>
        )}
      </div>
      <div className="mt-5 rounded-xl border border-border bg-white p-6">
        <h2 className="text-lg font-bold">Organization onboarding</h2>
        {requests.error ? (
          <p role="alert" className="mt-3 text-sm text-red-700">
            Requests could not be loaded.
          </p>
        ) : (
          <>
            {requests.data?.length ? (
              <ul className="mt-3 space-y-2 text-sm">
                {requests.data.map((request) => (
                  <li key={request.id}>
                    {request.organization_name} · {request.status}
                  </li>
                ))}
              </ul>
            ) : null}
            {!requests.data?.some(
              (request) => request.status === "pending",
            ) && <OrganizationRequest />}
          </>
        )}
      </div>
    </section>
  );
}
