import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { markNotificationRead, saveNotificationPreferences } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Notifications",
  robots: { index: false, follow: false },
};

export default async function Notifications({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; result?: string }>;
}) {
  const client = await createClient();
  if (!client || !(await client.auth.getUser()).data.user) redirect("/login");
  const query = await searchParams;
  const page = z.coerce
    .number()
    .int()
    .min(1)
    .max(10000)
    .catch(1)
    .parse(query.page ?? 1);
  const offset = (page - 1) * 20;
  const { data, error, count } = await client
    .from("care_notifications")
    .select("id,event,created_at,read_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .order("id")
    .range(offset, offset + 19);
  if (error) throw new Error("Notifications could not be loaded");
  const preferences = await client
    .from("care_notification_preferences")
    .select("appointment_updates")
    .maybeSingle();
  if (preferences.error)
    throw new Error("Notification preferences could not be loaded");
  return (
    <section className="wrap space-y-4 py-10">
      <Link href="/workspace" className="text-primary underline">
        Account workspace
      </Link>
      <h1 className="text-3xl font-bold">Notifications</h1>
      {query.result === "failed" && (
        <p role="alert">The notification could not be updated.</p>
      )}
      {query.result === "preferences" && (
        <p role="status">Notification preferences saved.</p>
      )}
      <form
        action={saveNotificationPreferences}
        className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-white p-4"
      >
        <label className="text-sm">
          <input
            type="checkbox"
            name="appointments"
            defaultChecked={preferences.data?.appointment_updates ?? true}
          />{" "}
          Appointment notifications
        </label>
        <Button variant="outline">Save preferences</Button>
        <p className="w-full text-sm text-muted-foreground">
          Clinical release and invitation notices remain enabled.
        </p>
      </form>
      {!data.length ? (
        <p className="text-sm text-muted-foreground">No notifications.</p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-white">
          {data.map((note) => (
            <li
              key={note.id}
              className="flex flex-wrap items-center justify-between gap-3 p-4"
            >
              <div>
                <p className={note.read_at ? "font-medium" : "font-bold"}>
                  {note.event}
                </p>
                <p className="text-sm text-muted-foreground">
                  {note.created_at.slice(0, 10)} ·{" "}
                  {note.read_at ? "Read" : "Unread"}
                </p>
              </div>
              {!note.read_at && (
                <form action={markNotificationRead}>
                  <input type="hidden" name="id" value={note.id} />
                  <Button variant="outline">Mark as read</Button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
      <nav className="flex gap-3 text-primary" aria-label="Notification pages">
        {page > 1 && <Link href={`?page=${page - 1}`}>Previous</Link>}
        {(count ?? 0) > offset + 20 && (
          <Link href={`?page=${page + 1}`}>Next</Link>
        )}
      </nav>
    </section>
  );
}
