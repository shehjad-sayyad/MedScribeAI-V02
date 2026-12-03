import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";

async function changeClosure(form: FormData) {
  "use server";
  const client = await createClient();
  if (!client || !(await client.auth.getUser()).data.user) redirect("/login");
  const target = z.uuid().parse(form.get("organization"));
  const site = z.uuid().parse(form.get("branch"));
  const day = z.iso.date().parse(form.get("day"));
  const label =
    form.get("remove") === "yes"
      ? null
      : z.string().trim().min(2).max(160).parse(form.get("label"));
  const { error } = await client.rpc("save_clinic_closure", {
    target,
    site,
    day,
    label,
  });
  redirect(
    `/clinic/closures?organization=${target}&result=${error ? "failed" : "saved"}`,
  );
}

export async function Closures({
  organization,
  branches,
}: {
  organization: string;
  branches: { id: string; name: string }[];
}) {
  const client = await createClient();
  if (!client) redirect("/login");
  const { data, error } = await client
    .from("clinic_closures")
    .select("branch_id,closure_day,reason")
    .eq("organization_id", organization)
    .order("closure_day", { ascending: false })
    .limit(100);
  if (error) throw new Error("Closures could not be loaded");
  return (
    <section className="space-y-4">
      <p>
        Closures use the clinic time zone and block new appointments. Review and
        reschedule any existing appointments separately.
      </p>
      {branches.length > 0 && (
        <form
          className="space-y-3 rounded-xl border border-border bg-white p-4"
          action={changeClosure}
        >
          <input type="hidden" name="organization" value={organization} />
          <label className="block text-sm">
            Branch
            <select name="branch" required className="field mt-1">
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            Closure date
            <input name="day" type="date" required className="field mt-1" />
          </label>
          <label className="block text-sm">
            Reason
            <input
              name="label"
              minLength={2}
              maxLength={160}
              required
              className="field mt-1"
            />
          </label>
          <Button>Save closure</Button>
        </form>
      )}
      {!data.length && <p>No branch closures recorded.</p>}
      {data.map((item) => (
        <form
          key={item.branch_id + item.closure_day}
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-white p-4"
          action={changeClosure}
        >
          <p>
            {item.closure_day} ·{" "}
            {branches.find((branch) => branch.id === item.branch_id)?.name} ·{" "}
            {item.reason}
          </p>
          <input type="hidden" name="organization" value={organization} />
          <input type="hidden" name="branch" value={item.branch_id} />
          <input type="hidden" name="day" value={item.closure_day} />
          <Button name="remove" value="yes" variant="outline">
            Remove closure
          </Button>
        </form>
      ))}
    </section>
  );
}
