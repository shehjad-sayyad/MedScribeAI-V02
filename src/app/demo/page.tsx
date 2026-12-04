import { InquiryPage } from "@/components/inquiry-page";

export const metadata = { title: "Request a demo" };
export const dynamic = "force-dynamic";

export default function Page() {
  return <InquiryPage kind="demo" />;
}
