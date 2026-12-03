import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { PrintRecord } from "@/app/care/document-controls";
import { RecordView, type RecordRow } from "@/app/care/workspace";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Released medical record",
  robots: { index: false },
};

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const record = z.uuid().safeParse((await params).id);
  if (!record.success) notFound();
  const client = await createClient();
  if (!client || !(await client.auth.getUser()).data.user) redirect("/login");
  const { data, error } = await client.rpc("care_printable_release", {
    record_id: record.data,
  });
  if (error || !data) notFound();
  return (
    <section className="wrap space-y-5 py-10">
      <Link href="/patient" className="text-primary underline print:hidden">
        Patient portal
      </Link>
      <h1 className="text-3xl font-bold">Released medical record</h1>
      <PrintRecord />
      <RecordView record={data as RecordRow} />
    </section>
  );
}
