import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const input = z
    .object({ target: z.uuid(), day_from: z.iso.date(), day_to: z.iso.date() })
    .safeParse({
      target: q.get("organization"),
      day_from: q.get("from"),
      day_to: q.get("to"),
    });
  if (!input.success)
    return new Response("Choose a clinic and valid dates.", { status: 400 });
  const client = await createClient();
  if (!client || !(await client.auth.getUser()).data.user)
    return new Response(null, { status: 401 });
  const { data, error } = await client.rpc("clinic_date_report", input.data);
  if (error)
    return new Response("Report unavailable.", {
      status: error.code === "23514" ? 400 : 403,
    });
  const csv = [
    "Date,Appointments,Completed,Cancelled,No-show,Registrations",
    ...(
      (data ?? []) as {
        day: string;
        bookings: number;
        completed: number;
        cancelled: number;
        no_show: number;
        registrations: number;
      }[]
    ).map((row) =>
      [
        row.day,
        row.bookings,
        row.completed,
        row.cancelled,
        row.no_show,
        row.registrations,
      ].join(","),
    ),
  ].join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="clinic-activity.csv"',
      "Cache-Control": "private, no-store",
    },
  });
}
