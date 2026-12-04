import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requirePlatform } from "@/lib/supabase/require-platform";
import { Button } from "@/components/ui/button";

async function updateInquiry(form: FormData) {
  "use server";
  const client = await requirePlatform();
  const inquiry = z.uuid().parse(form.get("id"));
  const close_item =
    z.enum(["true", "false"]).parse(form.get("close")) === "true";
  const { error } = await client.rpc("platform_close_inquiry", {
    inquiry,
    close_item,
  });
  redirect(`/platform/inquiries?result=${error ? "failed" : "saved"}`);
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    view?: string;
    kind?: string;
    result?: string;
  }>;
}) {
  const client = await requirePlatform();
  const query = await searchParams;
  const page = z.coerce
    .number()
    .int()
    .min(1)
    .max(1000)
    .catch(1)
    .parse(query.page ?? 1);
  const kind = z
    .enum(["contact", "demo", "all"])
    .catch("all")
    .parse(query.kind);
  const view = z
    .enum(["open", "closed", "all"])
    .catch("open")
    .parse(query.view);
  const first = (page - 1) * 15;
  let list = client
    .from("inquiries")
    .select("id,kind,name,email,message,created_at,closed_at")
    .order("created_at", { ascending: false })
    .order("id")
    .range(first, first + 15);
  if (kind !== "all") list = list.eq("kind", kind);
  if (view === "open") list = list.is("closed_at", null);
  if (view === "closed") list = list.not("closed_at", "is", null);
  const { data, error } = await list;
  if (error) throw new Error("Inquiries could not be loaded");
  const href = (n: number) => `?page=${n}&view=${view}&kind=${kind}`;
  return (
    <section className="space-y-4">
      <h1 className="text-3xl font-bold">Contact and demo requests</h1>
      <form className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          Status
          <select className="field" name="view" defaultValue={view}>
            <option value="open">Open</option>
            <option value="closed">Closed</option>
            <option value="all">All</option>
          </select>
        </label>
        <label className="text-sm">
          Kind
          <select className="field" name="kind" defaultValue={kind}>
            <option value="all">All</option>
            <option value="contact">Contact</option>
            <option value="demo">Demo</option>
          </select>
        </label>
        <Button>Apply filters</Button>
      </form>
      {query.result && (
        <p role="status">
          {query.result === "saved"
            ? "Inquiry updated."
            : "Inquiry could not be updated."}
        </p>
      )}
      {!data.length && <p>No inquiries match this view.</p>}
      <ul className="space-y-3">
        {data.slice(0, 15).map((item) => (
          <li
            key={item.id}
            className="space-y-2 rounded-xl border border-border bg-white p-4"
          >
            <h2 className="break-words font-semibold">
              {item.name} · {item.kind}
            </h2>
            <p className="break-all text-sm text-muted-foreground">
              {item.email} · {item.created_at.slice(0, 10)}
            </p>
            <p className="whitespace-pre-wrap break-words text-sm">
              {item.message}
            </p>
            <form action={updateInquiry}>
              <input type="hidden" name="id" value={item.id} />
              <input
                type="hidden"
                name="close"
                value={String(!item.closed_at)}
              />
              <Button variant="outline">
                {item.closed_at ? "Reopen inquiry" : "Close inquiry"}
              </Button>
            </form>
          </li>
        ))}
      </ul>
      <nav aria-label="Inquiry pages" className="flex gap-3 text-primary">
        {page > 1 && <Link href={href(page - 1)}>Previous</Link>}
        {data.length > 15 && <Link href={href(page + 1)}>Next</Link>}
      </nav>
    </section>
  );
}
