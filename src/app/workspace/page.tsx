import Link from "next/link";
import { redirect } from "next/navigation";
import { acceptClinicInvitation } from "./actions";
import { signOut } from "@/app/auth/actions";
import { OrganizationRequest } from "@/components/organization-request";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata = { title: "Workspace", robots: { index: false } };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ signout?: string; invite?: string }>;
}) {
  const client = await createClient();
  if (!client) redirect("/login");
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) redirect("/login");

  const [{ data, error }, requests, operator, invitations] = await Promise.all([
    client.rpc("my_organization_memberships"),
    client
      .from("organization_requests")
      .select("id, organization_name, status")
      .eq("requester_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20),
    client.rpc("is_platform_operator"),
    client.rpc("my_clinic_invitations"),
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
      <nav
        aria-label="Patient care workspaces"
        className="mt-5 flex flex-wrap gap-4 text-sm"
      >
        <Link
          href="/workspace/notifications"
          className="text-primary underline"
        >
          Notifications
        </Link>
        <Link className="text-primary underline" href="/patient">
          Patient portal
        </Link>
        {(data ?? []).some(
          (membership: { role_name: string }) =>
            membership.role_name === "RECEPTIONIST",
        ) && (
          <Link className="text-primary underline" href="/reception">
            Reception desk
          </Link>
        )}
        {(data ?? []).some(
          (membership: { role_name: string }) =>
            membership.role_name === "DOCTOR",
        ) && (
          <Link className="text-primary underline" href="/doctor">
            Clinical workstation
          </Link>
        )}
      </nav>
      <Link
        href="/patient/identity"
        className="mt-3 inline-block text-sm text-primary underline"
      >
        Patient account links
      </Link>
      {query.invite && (
        <p role="status" className="mt-4 text-sm">
          {query.invite === "accepted"
            ? "Clinic invitation accepted."
            : "The invitation could not be accepted. It may be expired, revoked, or limited by the subscription."}
        </p>
      )}
      {invitations.data?.length ? (
        <section className="mt-5 space-y-3 rounded-xl border border-border bg-white p-5">
          <h2 className="font-bold">Clinic invitations</h2>
          {invitations.data.map(
            (invite: {
              id: string;
              organization_name: string;
              role_name: string;
            }) => (
              <form
                action={acceptClinicInvitation}
                key={invite.id}
                className="flex flex-wrap items-center justify-between gap-3"
              >
                <input type="hidden" name="invitation" value={invite.id} />
                <span>
                  {invite.organization_name} · {invite.role_name}
                </span>
                <Button>Accept invitation</Button>
              </form>
            ),
          )}
        </section>
      ) : null}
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
