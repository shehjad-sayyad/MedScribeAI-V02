import { InquiryPage } from "@/components/inquiry-page";

export const metadata = { title: "Contact" };
export const dynamic = "force-dynamic";

export default function Page() {
  return <InquiryPage kind="contact" />;
}
