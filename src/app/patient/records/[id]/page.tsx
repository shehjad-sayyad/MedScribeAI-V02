import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { PrintRecord } from "@/app/care/document-controls";
import {
  hasPrescription,
  PrescriptionItems,
  RecordView,
  type RecordRow,
} from "@/app/care/workspace";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Released medical record",
  robots: { index: false },
};

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ view?: string }>;
}) {
  const record = z.uuid().safeParse((await params).id);
  if (!record.success) notFound();
  const client = await createClient();
  if (!client || !(await client.auth.getUser()).data.user) redirect("/login");
  const { data, error } = await client.rpc("care_printable_release", {
    record_id: record.data,
  });
  if (error || !data) notFound();
  const recordData = data as RecordRow;
  const prescriptionOnly = (await searchParams).view === "prescription";
  if (prescriptionOnly && !hasPrescription(recordData)) notFound();
  return (
    <section className="wrap space-y-5 py-10">
      <Link href="/patient" className="text-primary underline print:hidden">
        Patient portal
      </Link>
      <h1 className="text-3xl font-bold">
        {prescriptionOnly ? "Released prescription" : "Released medical record"}
      </h1>
      <PrintRecord />
      {!prescriptionOnly && hasPrescription(recordData) && (
        <Link
          href="?view=prescription"
          className="text-sm text-primary underline print:hidden"
        >
          Open printable prescription
        </Link>
      )}
      {prescriptionOnly ? (
        <div className="space-y-4">
          <p className="text-sm">
            Record version {recordData.version} · Synthetic prototype
          </p>
          <PrescriptionItems record={recordData} />
        </div>
      ) : (
        <RecordView record={recordData} />
      )}
    </section>
  );
}
