import { cookies } from "next/headers";
import { patientLanguages, type PatientLanguage } from "@/lib/patient-language";
import { CareWorkspace, type CareQuery } from "@/app/care/workspace";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<CareQuery>;
}) {
  const value = (await cookies()).get("medscribe-patient-lang")?.value;
  const language =
    value && Object.hasOwn(patientLanguages, value)
      ? (value as PatientLanguage)
      : "en";
  return (
    <CareWorkspace
      route="patient"
      query={await searchParams}
      language={language}
    />
  );
}
