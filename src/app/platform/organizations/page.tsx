import Link from "next/link";
import { OnboardingReview } from "@/components/onboarding-review";
import { requirePlatform } from "@/lib/supabase/require-platform";

export const metadata = { title: "Platform organizations" };
const pageSize = 25;

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const client = await requirePlatform();
  const query = await searchParams;
  const page = Number(query.page ?? 1);
  const index =
    Number.isSafeInteger(page) && page > 0 && page <= 100_000 ? page : 1;
  const start = (index - 1) * pageSize;
  const [organizations, requests] = await Promise.all([
    client
      .from("organizations")
      .select("id, name, status", { count: "exact" })
      .order("name")
      .order("id")
      .range(start, start + pageSize - 1),
    client
      .from("organization_requests")
      .select("id, organization_name, created_at")
      .eq("status", "pending")
      .order("created_at")
      .limit(50),
  ]);

  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">Organizations</h1>
      <section className="mt-7">
        <h2 className="text-lg font-semibold">Registered organizations</h2>
        {organizations.error ? (
          <p role="alert" className="mt-3 text-red-700">
            Organizations could not be loaded.
          </p>
        ) : organizations.data?.length ? (
          <ul className="mt-3 divide-y divide-border rounded-xl border border-border bg-white">
            {organizations.data.map((organization) => (
              <li
                className="flex items-center justify-between gap-3 px-4 py-3"
                key={organization.id}
              >
                <Link
                  className="font-medium text-primary underline"
                  href={`/platform/organizations/${organization.id}`}
                >
                  {organization.name}
                </Link>
                <span className="text-sm capitalize text-muted-foreground">
                  {organization.status}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-muted-foreground">
            No organizations on this page.
          </p>
        )}
        <nav
          aria-label="Organization pages"
          className="mt-3 flex gap-4 text-sm text-primary"
        >
          {index > 1 && <Link href={`?page=${index - 1}`}>Previous</Link>}
          {start + pageSize < (organizations.count ?? 0) && (
            <Link href={`?page=${index + 1}`}>Next</Link>
          )}
        </nav>
      </section>
      <section className="mt-7">
        <h2 className="text-lg font-semibold">Pending onboarding requests</h2>
        {requests.error ? (
          <p role="alert" className="mt-3 text-red-700">
            Requests could not be loaded.
          </p>
        ) : requests.data?.length ? (
          <ul className="mt-3 grid gap-3">
            {requests.data.map((request) => (
              <li
                className="rounded-xl border border-border bg-white p-5"
                key={request.id}
              >
                <h3 className="font-semibold">{request.organization_name}</h3>
                <time
                  className="text-xs text-muted-foreground"
                  dateTime={request.created_at}
                >
                  {new Date(request.created_at).toISOString().slice(0, 10)}
                </time>
                <OnboardingReview
                  id={request.id}
                  name={request.organization_name}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-muted-foreground">
            There are no pending requests.
          </p>
        )}
      </section>
    </>
  );
}
