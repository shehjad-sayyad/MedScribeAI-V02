import { InquiryForm } from "@/components/inquiry-form";
import { getSupabaseConfig } from "@/lib/config";

export function InquiryPage({ kind }: { kind: "demo" | "contact" }) {
  return (
    <section className="wrap min-h-[60vh] py-14">
      <div className="max-w-xl">
        <h1 className="text-4xl font-bold tracking-tight">
          {kind === "demo" ? "Request a demonstration" : "Contact the project"}
        </h1>
        <p className="mt-4 leading-7 text-muted-foreground">
          {kind === "demo"
            ? "Tell us what you would like to see in a synthetic clinic walkthrough."
            : "Send a question about the project or academic evaluation."}{" "}
          Keep patient data out of your message.
        </p>
        <InquiryForm kind={kind} available={Boolean(getSupabaseConfig())} />
      </div>
    </section>
  );
}
