import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { OrganizationStatus } from "@/components/organization-status";
import { requirePlatform } from "@/lib/supabase/require-platform";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const client = await requirePlatform();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const { data, error } = await client
    .from("organizations")
    .select("id, name, status")
    .eq("id", id.data)
    .maybeSingle();
  if (error)
    return (
      <p role="alert" className="text-sm text-red-700">
        The organization could not be loaded.
      </p>
    );
  if (!data) notFound();
  const status = z.enum(["active", "suspended"]).parse(data.status);

  return (
    <>
      <Link
        className="text-sm text-primary underline"
        href="/platform/organizations"
      >
        Organizations
      </Link>
      <h1 className="mt-3 text-3xl font-bold tracking-tight">{data.name}</h1>
      <p className="mt-2 capitalize text-muted-foreground">{status}</p>
      <div className="mt-6 rounded-xl border border-border bg-white p-5">
        <OrganizationStatus key={status} id={data.id} status={status} />
      </div>
    </>
  );
}
