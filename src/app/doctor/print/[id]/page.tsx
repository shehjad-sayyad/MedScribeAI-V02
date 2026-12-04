import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  hasPrescription,
  PrescriptionItems,
  RecordView,
  type RecordRow,
} from "@/app/care/workspace";
import { PrintRecord } from "@/app/care/document-controls";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Printable clinical record",
  robots: { index: false, follow: false },
};

export default async function PrintPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ view?: string }>;
}) {
  const parsed = z.uuid().safeParse((await params).id);
  if (!parsed.success) notFound();
  const client = await createClient();
  if (!client || !(await client.auth.getUser()).data.user) redirect("/login");
  const { data, error } = await client
    .from("care_records")
    .select(
      "id,visit_id,status,version,subjective,objective,assessment,plan,medications,medication,dosage,frequency,duration,instructions",
    )
    .eq("id", parsed.data)
    .maybeSingle();
  if (error) throw new Error("Printable record could not be loaded");
  if (!data) notFound();
  const recordData = data as RecordRow;
  const prescriptionOnly = (await searchParams).view === "prescription";
  if (
    prescriptionOnly &&
    (!["approved", "released"].includes(data.status) ||
      !hasPrescription(recordData))
  )
    notFound();
  return (
    <section className="wrap space-y-5 py-10">
      <h1 className="text-2xl font-bold">
        {prescriptionOnly
          ? "MedScribeAI prescription"
          : "MedScribeAI clinical record"}
      </h1>
      <p className="text-sm capitalize">
        {data.status.replaceAll("_", " ")} · Synthetic prototype
      </p>
      <PrintRecord />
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
