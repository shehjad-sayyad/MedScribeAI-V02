import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { PrintRecord } from "@/app/care/document-controls";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Printable clinic ledger entry",
  robots: { index: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const client = await createClient();
  if (!client || !(await client.auth.getUser()).data.user) redirect("/login");
  const { data, error } = await client
    .from("clinic_billing_records")
    .select(
      "organization_id,reference,service_description,amount_minor,currency,status,created_at",
    )
    .eq("id", id.data)
    .maybeSingle();
  if (error || !data) notFound();
  const formatted = new Intl.NumberFormat("en", {
    style: "currency",
    currency: data.currency,
  }).format(data.amount_minor / 100);
  return (
    <section className="wrap space-y-4 py-10">
      <Link
        className="text-primary underline print:hidden"
        href={`/clinic/billing?organization=${data.organization_id}`}
      >
        Billing ledger
      </Link>
      <h1 className="text-3xl font-bold">Manual billing record</h1>
      <p className="font-semibold">{data.reference}</p>
      <p className="whitespace-pre-wrap">{data.service_description}</p>
      <dl className="grid max-w-md grid-cols-2 gap-3">
        <dt>Amount</dt>
        <dd>{formatted}</dd>
        <dt>Status</dt>
        <dd className="capitalize">{data.status}</dd>
        <dt>Created</dt>
        <dd>{data.created_at.slice(0, 10)}</dd>
      </dl>
      <PrintRecord />
    </section>
  );
}
