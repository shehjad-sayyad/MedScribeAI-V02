import Link from "next/link";
import type { createClient } from "@/lib/supabase/server";

export const appointmentStates = [
  "booked",
  "waiting",
  "called",
  "in_consultation",
  "completed",
  "cancelled",
  "no_show",
] as const;

const viewNames = {
  day: "Day",
  week: "Week",
  month: "Month",
  agenda: "Agenda",
  provider: "Provider",
} as const;

function dateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function shiftDay(date: Date, amount: number) {
  const shifted = new Date(date);
  shifted.setUTCDate(shifted.getUTCDate() + amount);
  return shifted;
}

export function calendarRange(
  raw: string | undefined,
  requestedView: string | undefined,
  today: string,
) {
  const candidate =
    typeof raw === "string" && /^20\d{2}-\d{2}-\d{2}$/.test(raw)
      ? new Date(raw)
      : null;
  const date =
    candidate && Number.isFinite(+candidate) && dateKey(candidate) === raw
      ? candidate
      : new Date(today);
  const view =
    requestedView && Object.hasOwn(viewNames, requestedView)
      ? (requestedView as keyof typeof viewNames)
      : "week";
  const monday = shiftDay(date, -((date.getUTCDay() + 6) % 7));
  let first = date;
  let last = shiftDay(date, 1);
  let previous = shiftDay(date, -1);
  let next = last;

  if (view === "week" || view === "agenda" || view === "provider") {
    first = monday;
    last = shiftDay(monday, 7);
    previous = shiftDay(date, -7);
    next = shiftDay(date, 7);
  } else if (view === "month") {
    first = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
    previous = new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - 1, 1),
    );
    last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));
    next = last;
  }

  return { view, date, first, last, previous, next };
}

export async function AppointmentCalendar({
  client,
  organization,
  branch,
  timezone,
  day,
  view: requestedView,
  clinician,
  status,
  doctors,
  slots,
}: {
  client: NonNullable<Awaited<ReturnType<typeof createClient>>>;
  organization: string;
  branch: string;
  timezone: string;
  day?: string;
  view?: string;
  clinician?: string;
  status?: string;
  doctors: { id: string; name: string }[];
  slots: { id: string; doctor_id: string; starts_at: string }[];
}) {
  const zonedDate = new Intl.DateTimeFormat("sv-SE", {
    timeZone: timezone,
    dateStyle: "short",
  });
  const clock = new Intl.DateTimeFormat("en", {
    timeZone: timezone,
    timeStyle: "short",
  });
  const dayLabel = new Intl.DateTimeFormat("en", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  const today = zonedDate.format(new Date());
  const { view, date, first, last, previous, next } = calendarRange(
    day,
    requestedView,
    today,
  );
  const selectedStatus = appointmentStates.find((state) => state === status);
  const selectedDoctor = doctors.some((doctor) => doctor.id === clinician)
    ? clinician
    : undefined;
  const criteria = new URLSearchParams({ branch, view });
  if (selectedDoctor) criteria.set("clinician", selectedDoctor);
  if (selectedStatus) criteria.set("status", selectedStatus);
  const href = (key: string, mode = view) => {
    const params = new URLSearchParams(criteria);
    params.set("day", key);
    params.set("view", mode);
    return `/reception?${params}#calendar`;
  };

  // Overfetch the edge days so fractional offsets and DST cannot hide visits.
  // Database RLS and the explicit organization/branch predicates still apply.
  let request = client
    .from("care_visit_list")
    .select("id,patient_name,status,starts_at,doctor_id")
    .eq("organization_id", organization)
    .eq("branch_id", branch)
    .gte("starts_at", shiftDay(first, -1).toISOString())
    .lt("starts_at", shiftDay(last, 1).toISOString())
    .order("starts_at")
    .order("id")
    .limit(501);
  if (selectedDoctor) request = request.eq("doctor_id", selectedDoctor);
  if (selectedStatus) request = request.eq("status", selectedStatus);
  const [{ data, error }, closures] = await Promise.all([
    request,
    client.rpc("care_calendar_closure_days", {
      target: organization,
      site: branch,
      first_day: dateKey(first),
      after_last_day: dateKey(last),
    }),
  ]);
  const closedDays = new Set<string>(closures.data ?? []);
  const names = new Map(doctors.map(({ id, name }) => [id, name]));
  const records = [
    ...(data ?? []).slice(0, 500).map((visit) => ({
      id: visit.id,
      title: visit.patient_name,
      doctor: visit.doctor_id,
      time: visit.starts_at,
      state: String(visit.status).replaceAll("_", " "),
    })),
    ...(!selectedStatus
      ? slots
          .filter(
            (slot) => !selectedDoctor || slot.doctor_id === selectedDoctor,
          )
          .map((slot) => ({
            id: slot.id,
            title: "Available slot",
            doctor: slot.doctor_id,
            time: slot.starts_at,
            state: "available",
          }))
      : []),
  ].sort((a, b) => a.time.localeCompare(b.time));

  return (
    <section
      id="calendar"
      className="brand-panel space-y-5 p-4 sm:p-6"
      aria-labelledby="calendar-heading"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="calendar-heading" className="text-xl font-semibold">
          Appointment calendar
        </h2>
        <Link
          href="#booking"
          className="text-sm font-semibold text-primary underline"
        >
          Book or reschedule
        </Link>
      </div>
      <nav className="flex flex-wrap gap-2 text-sm" aria-label="Calendar views">
        {Object.entries(viewNames).map(([key, name]) => (
          <Link
            key={key}
            href={href(dateKey(date), key as keyof typeof viewNames)}
            aria-current={view === key ? "page" : undefined}
            className={view === key ? "button" : "button button-outline"}
          >
            {name}
          </Link>
        ))}
      </nav>
      <form
        action="/reception"
        className="flex flex-wrap items-end gap-3 text-sm"
      >
        <input type="hidden" name="branch" value={branch} />
        <input type="hidden" name="view" value={view} />
        <label className="grid gap-1">
          Date
          <input
            className="field"
            type="date"
            name="day"
            defaultValue={dateKey(date)}
            min="2000-01-01"
            max="2099-12-31"
          />
        </label>
        <label className="grid gap-1">
          Doctor
          <select
            className="field"
            name="clinician"
            defaultValue={selectedDoctor ?? ""}
          >
            <option value="">All doctors</option>
            {doctors.map((doctor) => (
              <option key={doctor.id} value={doctor.id}>
                {doctor.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          Appointment status
          <select
            className="field"
            name="status"
            defaultValue={selectedStatus ?? ""}
          >
            <option value="">All statuses</option>
            {appointmentStates.map((state) => (
              <option key={state} value={state}>
                {state.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </label>
        <button className="button" type="submit">
          Apply calendar filters
        </button>
      </form>
      <nav
        className="flex flex-wrap gap-4 text-sm text-primary underline"
        aria-label="Calendar dates"
      >
        <Link href={href(dateKey(previous))}>Previous period</Link>
        <Link href={href(today)}>Today</Link>
        <Link href={href(dateKey(next))}>Next period</Link>
      </nav>
      {error || closures.error ? (
        <p role="alert">
          The calendar could not load appointments. Try reloading the page.
        </p>
      ) : (
        <>
          {(data?.length ?? 0) > 500 && (
            <p role="status">
              More appointments match this range. Choose a shorter period or a
              doctor.
            </p>
          )}
          <div
            className={
              view === "month" || view === "week"
                ? "grid gap-2 sm:grid-cols-2 lg:grid-cols-7"
                : "grid gap-2"
            }
          >
            {view === "month" &&
              Array.from({ length: (first.getUTCDay() + 6) % 7 }, (_, i) => (
                <div key={i} className="hidden lg:block" aria-hidden="true" />
              ))}
            {Array.from(
              { length: (Number(last) - Number(first)) / 86_400_000 },
              (_, i) => {
                const calendarDay = shiftDay(first, i);
                const key = dateKey(calendarDay);
                const items = records.filter(
                  (record) => zonedDate.format(new Date(record.time)) === key,
                );
                if (view === "provider")
                  items.sort(
                    (a, b) =>
                      (names.get(a.doctor) ?? "").localeCompare(
                        names.get(b.doctor) ?? "",
                      ) || a.time.localeCompare(b.time),
                  );
                if (view === "agenda" && !items.length && !closedDays.has(key))
                  return null;
                return (
                  <div
                    key={key}
                    className="min-w-0 rounded-lg border border-border bg-background p-2"
                  >
                    <h3 className="text-sm font-semibold">
                      <Link
                        href={href(key, "day")}
                        className="hover:underline"
                        aria-current={key === today ? "date" : undefined}
                      >
                        {dayLabel.format(calendarDay)}
                      </Link>
                    </h3>
                    {closedDays.has(key) && (
                      <p className="mt-2 text-xs font-semibold text-amber-900">
                        Branch closed
                      </p>
                    )}
                    {items.length === 0 && !closedDays.has(key) && (
                      <p className="mt-2 text-xs text-muted-foreground">
                        No visits or open slots
                      </p>
                    )}
                    <ul className="mt-2 space-y-2">
                      {items.map((item) => (
                        <li key={item.id}>
                          <details
                            className={`rounded border-l-4 px-2 py-1.5 text-xs break-words ${item.state === "available" ? "border-emerald-600 bg-emerald-50" : ["cancelled", "no show"].includes(item.state) ? "border-slate-500 bg-slate-100" : "border-sky-700 bg-sky-50"}`}
                          >
                            <summary className="cursor-pointer font-medium">
                              {clock.format(new Date(item.time))} · {item.title}
                            </summary>
                            <p className="mt-1 capitalize">{item.state}</p>
                            <p>{names.get(item.doctor) ?? "Assigned doctor"}</p>
                          </details>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              },
            )}
          </div>
          {view === "agenda" &&
            closedDays.size === 0 &&
            !records.some((record) => {
              const key = zonedDate.format(new Date(record.time));
              return key >= dateKey(first) && key < dateKey(last);
            }) && <p>No visits or open slots in this period.</p>}
        </>
      )}
    </section>
  );
}
