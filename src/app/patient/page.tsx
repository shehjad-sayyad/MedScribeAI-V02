import { CareWorkspace, type CareQuery } from "@/app/care/workspace";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<CareQuery>;
}) {
  return <CareWorkspace route="patient" query={await searchParams} />;
}
