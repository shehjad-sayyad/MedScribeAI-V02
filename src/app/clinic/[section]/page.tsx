import { saveCosignPolicy, savePrescriptionLimit } from "../actions";
import { Closures } from "../closures";
import { ManagedRecords } from "../managed-records";
import { Brand } from "@/components/brand";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { saveClinic } from "../actions";
import { ClinicTeam } from "../team";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Clinic administration",
  robots: { index: false },
};

const sections = {
  dashboard: "Dashboard",
  organization: "Organization",
  branches: "Branches",
  closures: "Closures",
  departments: "Departments",
  doctors: "Doctors",
  staff: "Staff",
  invitations: "Invitations",
  roles: "Roles",
  permissions: "Permissions",
  schedules: "Schedules",
  patients: "Patients",
  appointments: "Appointments",
  queue: "Queue",
  templates: "Templates",
  billing: "Billing",
  reports: "Reports",
  notifications: "Notifications",
  audit: "Audit",
  settings: "Settings",
};

type Membership = { organization_id: string; organization_name: string };
type Section = keyof typeof sections;

function Field({
  name,
  label,
  value = "",
  required = false,
  max = 100,
  type = "text",
}: {
  name: string;
  label: string;
  value?: string;
  required?: boolean;
  max?: number;
  type?: string;
}) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <input
        name={name}
        type={type}
        defaultValue={value}
        required={required}
        maxLength={max}
        className="mt-1 block w-full rounded-md border border-border p-2"
      />
    </label>
  );
}

function ClinicForm({
  section,
  organization,
  id,
  children,
}: {
  section: Section;
  organization: string;
  id?: string;
  children: React.ReactNode;
}) {
  return (
    <form
      action={saveClinic}
      className="grid gap-3 rounded-xl border border-border bg-white p-4 sm:grid-cols-2"
    >
      <input type="hidden" name="section" value={section} />
      <input type="hidden" name="organization" value={organization} />
      <input type="hidden" name="id" value={id ?? ""} />
      {children}
      <div className="sm:col-span-2">
        <Button>Save</Button>
      </div>
    </form>
  );
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{
    organization?: string;
    result?: string;
    q?: string;
    duplicate?: string;
  }>;
}) {
  const { section: segment } = await params;
  if (!Object.hasOwn(sections, segment)) notFound();
  const section = segment as Section;
  const query = await searchParams;

  const client = await createClient();
  if (!client || !(await client.auth.getUser()).data.user) redirect("/login");
  const { data, error } = await client.rpc("my_clinic_admin_locations");
  if (error) throw new Error("Clinic memberships could not be loaded");
  const eligible = (data ?? []) as Membership[];

  const organization = query.organization ?? eligible[0]?.organization_id;
  if (
    !organization ||
    !z.uuid().safeParse(organization).success ||
    !eligible.some((membership) => membership.organization_id === organization)
  )
    notFound();

  const [profile, branches, departments, audit] = await Promise.all([
    client
      .from("organizations")
      .select(
        "name,status,clinic_email,clinic_phone,clinic_brand,clinic_timezone,clinical_cosign_required,prescription_item_limit",
      )
      .eq("id", organization)
      .single(),
    client
      .from("clinic_branches")
      .select("id,name,address,contact,working_hours,active")
      .eq("organization_id", organization)
      .order("name"),
    client
      .from("clinic_departments")
      .select("id,name,branch_id,active")
      .eq("organization_id", organization)
      .order("name"),
    section === "dashboard" || section === "audit"
      ? client
          .from("clinic_admin_audit")
          .select("id,event,created_at")
          .eq("organization_id", organization)
          .order("created_at", { ascending: false })
          .limit(section === "audit" ? 50 : 5)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (profile.error || branches.error || departments.error || audit.error)
    throw new Error("Clinic data could not be loaded");
  const metrics = [
    "reports",
    "dashboard",
    "patients",
    "appointments",
    "queue",
  ].includes(section)
    ? await client
        .rpc("care_clinic_metrics", { target: organization })
        .maybeSingle()
    : null;
  if (metrics?.error) throw new Error("Clinic metrics could not be loaded");
  const totals = metrics?.data as {
    patients: number;
    bookings: number;
    waiting: number;
    consultations: number;
    completed: number;
    cancelled: number;
  } | null;
  const trends =
    section === "reports"
      ? await client.rpc("care_clinic_trends", { target: organization })
      : null;
  if (trends?.error) throw new Error("Clinic trends could not be loaded");
  const href = (path: Section, target = organization) =>
    `/clinic/${path}?organization=${target}`;

  return (
    <div className="wrap grid gap-8 py-8 lg:grid-cols-[14rem_minmax(0,1fr)]">
      <aside className="brand-panel self-start space-y-4 p-4">
        <Brand size="small" />
        <Link href="/workspace" className="text-sm text-primary underline">
          Account workspace
        </Link>
        <div className="rounded-lg border border-border bg-white p-3">
          <h2 className="font-bold">Your clinics</h2>
          {eligible.map((membership) => (
            <Link
              key={membership.organization_id}
              href={href(section, membership.organization_id)}
              aria-current={
                organization === membership.organization_id ? "true" : undefined
              }
              className="mt-2 block text-sm text-primary hover:underline"
            >
              {membership.organization_name}
            </Link>
          ))}
        </div>
        <nav
          aria-label="Clinic navigation"
          className="flex flex-wrap gap-2 lg:flex-col"
        >
          {(Object.entries(sections) as [Section, string][]).map(
            ([key, title]) => (
              <Link
                key={key}
                href={href(key)}
                aria-current={key === section ? "page" : undefined}
                className={`rounded px-3 py-1.5 text-sm ${key === section ? "bg-primary text-white" : "hover:bg-slate-100"}`}
              >
                {title}
              </Link>
            ),
          )}
        </nav>
      </aside>
      <section className="min-w-0 space-y-5">
        <header className="brand-night rounded-2xl p-5 sm:p-7">
          <p className="text-sm text-slate-200">
            {profile.data.clinic_brand || profile.data.name}
          </p>
          <h1 className="text-3xl font-bold">{sections[section]}</h1>
        </header>
        {query.result && (
          <p role="status" className="rounded border border-border p-3 text-sm">
            {query.result === "saved"
              ? "Changes saved."
              : query.result === "limit"
                ? "The subscription limits active branches."
                : query.result === "duplicate"
                  ? "A record or pending invitation already exists."
                  : query.result === "invite-inbox"
                    ? "Invitation saved in the recipient’s workspace inbox. Email delivery is unavailable."
                    : "Changes could not be saved."}
          </p>
        )}
        {section === "dashboard" && (
          <dl className="grid gap-3 sm:grid-cols-3">
            {[
              ["Organization status", profile.data.status],
              ["Total branches", branches.data.length],
              [
                "Active departments",
                departments.data.filter((d) => d.active).length,
              ],
            ].map(([name, value]) => (
              <div
                key={name}
                className="rounded-lg border border-border bg-white p-4"
              >
                <dt className="text-sm text-muted-foreground">{name}</dt>
                <dd className="mt-2 text-xl font-bold capitalize">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {(section === "dashboard" || section === "audit") && (
          <div className="rounded-lg border border-border bg-white p-4">
            <h2 className="font-bold">Administrative activity</h2>
            {audit.data.length ? (
              <ul className="mt-3 divide-y divide-border">
                {audit.data.map((event) => (
                  <li
                    key={event.id}
                    className="flex flex-wrap justify-between gap-2 py-2 text-sm"
                  >
                    <span>{event.event}</span>
                    <time dateTime={event.created_at}>
                      {new Date(event.created_at).toISOString().slice(0, 10)}
                    </time>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                No activity has been recorded.
              </p>
            )}
          </div>
        )}
        {section === "settings" && (
          <section className="brand-panel p-4">
            <h2 className="font-semibold">Independent clinical review</h2>
            <form action={saveCosignPolicy} className="mt-3 space-y-3">
              <input type="hidden" name="organization" value={organization} />
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="required"
                  defaultChecked={profile.data.clinical_cosign_required}
                />
                Require an independent co-sign on new submissions
              </label>
              <button className="button">Save review policy</button>
            </form>
          </section>
        )}
        {section === "settings" && (
          <section className="brand-panel p-4">
            <h2 className="font-semibold">Prescription limits</h2>
            <form action={savePrescriptionLimit} className="mt-3 space-y-3">
              <input type="hidden" name="organization" value={organization} />
              <label className="block text-sm">
                Maximum medication entries per prescription
                <input
                  type="number"
                  name="limit"
                  min={1}
                  max={5}
                  required
                  defaultValue={profile.data.prescription_item_limit}
                  className="field"
                />
              </label>
              <p className="text-sm text-muted-foreground">
                Existing drafts can retain their current number of entries.
              </p>
              <button className="button">Save prescription limit</button>
            </form>
          </section>
        )}
        {(section === "organization" || section === "settings") && (
          <ClinicForm section="organization" organization={organization}>
            <Field
              label="Organization name"
              name="label"
              required
              max={150}
              value={profile.data.name}
            />
            <Field
              label="Brand name"
              name="brand"
              value={profile.data.clinic_brand ?? ""}
            />
            <Field
              label="Contact email"
              name="email"
              type="email"
              max={254}
              value={profile.data.clinic_email ?? ""}
            />
            <Field
              label="Contact phone"
              name="phone"
              max={50}
              value={profile.data.clinic_phone ?? ""}
            />
            <Field
              label="IANA timezone (for example Asia/Kolkata)"
              name="timezone"
              required
              value={profile.data.clinic_timezone}
            />
          </ClinicForm>
        )}
        {section === "branches" &&
          [null, ...branches.data].map((branch) => (
            <div key={branch?.id ?? "new"} className="space-y-2">
              <h2 className="font-bold">{branch?.name ?? "Add branch"}</h2>
              <ClinicForm
                section={section}
                organization={organization}
                id={branch?.id}
              >
                <Field
                  label="Branch name"
                  name="label"
                  required
                  value={branch?.name}
                />
                <Field
                  label="Address"
                  name="address"
                  max={300}
                  value={branch?.address}
                />
                <Field
                  label="Contact details"
                  name="contact"
                  value={branch?.contact}
                />
                <Field
                  label="Working hours"
                  name="hours"
                  max={300}
                  value={branch?.working_hours}
                />
                <label className="text-sm">
                  <input
                    type="checkbox"
                    name="active"
                    defaultChecked={branch?.active ?? true}
                  />{" "}
                  Active branch
                </label>
              </ClinicForm>
            </div>
          ))}
        {section === "departments" && (
          <>
            <form className="flex items-end gap-2">
              <input type="hidden" name="organization" value={organization} />
              <Field name="q" label="Find departments" value={query.q} />
              <Button variant="outline">Search</Button>
            </form>
            {[
              null,
              ...departments.data.filter((department) =>
                department.name
                  .toLowerCase()
                  .includes(
                    typeof query.q === "string" ? query.q.toLowerCase() : "",
                  ),
              ),
            ].map((department) => (
              <div key={department?.id ?? "new"} className="space-y-2">
                <h2 className="font-bold">
                  {department?.name ?? "Add department"}
                </h2>
                <ClinicForm
                  section={section}
                  organization={organization}
                  id={department?.id}
                >
                  <Field
                    label="Department name"
                    name="label"
                    required
                    value={department?.name}
                  />
                  <label className="text-sm font-medium">
                    Branch
                    <select
                      name="branch"
                      defaultValue={department?.branch_id ?? ""}
                      className="mt-1 block w-full rounded-md border border-border p-2"
                    >
                      <option value="">Organization-wide</option>
                      {branches.data.map((branch) => (
                        <option key={branch.id} value={branch.id}>
                          {branch.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-sm">
                    <input
                      type="checkbox"
                      name="active"
                      defaultChecked={department?.active ?? true}
                    />{" "}
                    Active department
                  </label>
                </ClinicForm>
              </div>
            ))}
          </>
        )}
        {[
          "dashboard",
          "staff",
          "doctors",
          "schedules",
          "invitations",
          "roles",
          "permissions",
        ].includes(section) && (
          <ClinicTeam
            organization={organization}
            section={section}
            branches={branches.data}
            departments={departments.data}
            search={typeof query.q === "string" ? query.q : ""}
            duplicate={query.duplicate}
          />
        )}
        {["patients", "appointments", "queue"].includes(section) && (
          <p className="text-sm text-muted-foreground">
            Clinic activity summary. Patient registration, booking and queue
            changes are available to authorized staff in the Reception desk.
          </p>
        )}
        {totals && (
          <section className="rounded-xl border border-border bg-white p-4">
            <h2 className="font-bold">Patient operations</h2>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              {[
                ["Registered patients", totals.patients],
                ["Bookings (30 days)", totals.bookings],
                ["Waiting or called", totals.waiting],
                ["In consultation", totals.consultations],
                ["Completed (30 days)", totals.completed],
                ["Cancelled (30 days)", totals.cancelled],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="font-bold">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
        {section === "reports" && (
          <form
            action="/api/clinic/report"
            className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-white p-4"
          >
            <input type="hidden" name="organization" value={organization} />
            <label className="text-sm">
              From
              <input type="date" className="field" name="from" required />
            </label>
            <label className="text-sm">
              To
              <input type="date" className="field" name="to" required />
            </label>
            <Button>Download activity CSV</Button>
          </form>
        )}
        {trends?.data?.length ? (
          <section className="overflow-x-auto rounded-xl border border-border bg-white p-4">
            <h2 className="font-bold">Last seven clinic days</h2>
            <table className="mt-3 w-full text-left text-sm">
              <thead>
                <tr>
                  <th scope="col">Day</th>
                  <th scope="col">Appointments</th>
                  <th scope="col">Completed</th>
                  <th scope="col">Registrations</th>
                </tr>
              </thead>
              <tbody>
                {trends.data.map(
                  (day: {
                    local_day: string;
                    appointments: number;
                    completed: number;
                    registrations: number;
                  }) => (
                    <tr key={day.local_day} className="border-t border-border">
                      <th scope="row" className="py-2 font-medium">
                        {day.local_day}
                      </th>
                      <td>{day.appointments}</td>
                      <td>{day.completed}</td>
                      <td>{day.registrations}</td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </section>
        ) : null}
        {section === "notifications" && (
          <Link
            className="text-primary underline"
            href="/workspace/notifications"
          >
            Open notification history
          </Link>
        )}
        {section === "closures" && (
          <Closures organization={organization} branches={branches.data} />
        )}
        {(section === "billing" || section === "templates") && (
          <ManagedRecords organization={organization} section={section} />
        )}
      </section>
    </div>
  );
}
