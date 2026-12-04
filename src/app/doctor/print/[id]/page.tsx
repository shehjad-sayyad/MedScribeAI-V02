import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { RecordView, type RecordRow } from "@/app/care/workspace";
import { PrintRecord } from "@/app/care/document-controls";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Printable clinical record",
  robots: { index: false, follow: false },
};

export default async function PrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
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
  return (
    <section className="wrap space-y-5 py-10">
      <h1 className="text-2xl font-bold">MedScribeAI clinical record</h1>
      <p className="text-sm capitalize">
        {data.status.replaceAll("_", " ")} · Synthetic prototype
      </p>
      <PrintRecord />
      <RecordView record={data as RecordRow} />
    </section>
  );
}
