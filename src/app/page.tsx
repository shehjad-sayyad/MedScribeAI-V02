import Link from "next/link";
import { clinicalIntelligence } from "@/lib/clinical-intelligence";
import {
  ArrowRight,
  CalendarDays,
  ClipboardList,
  FileText,
  HeartPulse,
  LayoutDashboard,
  LockKeyhole,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";

const capabilities = [
  {
    icon: CalendarDays,
    title: "Scheduling and check-in",
    text: "Give reception and clinical teams a shared view of the visit queue.",
  },
  {
    icon: Users,
    title: "Patient coordination",
    text: "Connect registration, intake and patient access across the visit.",
  },
  {
    icon: FileText,
    title: "Clinical documentation",
    text: "Structure SOAP notes for clinician review and controlled release.",
  },
];

function WorkflowPreview() {
  return (
    <figure className="text-foreground overflow-hidden rounded-xl border border-border bg-white shadow-[0_20px_60px_-30px_#142e35]">
      <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-3">
        <span className="flex items-center gap-2 text-xs font-semibold">
          <HeartPulse size={17} className="text-primary" /> Northpoint Demo
          Clinic
        </span>
        <span className="rounded bg-[#dceee8] px-2 py-1 text-[10px] font-semibold text-[#105451]">
          Synthetic preview
        </span>
      </div>
      <div className="grid sm:grid-cols-[135px_1fr]">
        <div
          className="hidden space-y-4 border-r border-border bg-[#eef3ef] px-3 py-5 text-xs text-muted-foreground sm:block"
          aria-hidden="true"
        >
          <div className="flex items-center gap-2 rounded bg-[#dceee8] px-2 py-2 font-semibold text-[#105451]">
            <LayoutDashboard size={14} /> Overview
          </div>
          <div className="flex items-center gap-2 px-2">
            <CalendarDays size={14} /> Schedule
          </div>
          <div className="flex items-center gap-2 px-2">
            <Users size={14} /> Patients
          </div>
          <div className="flex items-center gap-2 px-2">
            <ClipboardList size={14} /> Encounters
          </div>
        </div>
        <div className="p-5 sm:p-6">
          <p className="text-lg font-bold">Clinic overview</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Today’s patient flow
          </p>
          <div className="mt-5 grid grid-cols-3 gap-2">
            {[
              ["Appointments", "08"],
              ["Checked in", "03"],
              ["Completed", "02"],
            ].map(([label, count]) => (
              <div
                className="rounded-lg border border-border px-2 py-3 sm:px-3"
                key={label}
              >
                <div className="text-lg font-bold">{count}</div>
                <div className="mt-1 text-[10px] text-muted-foreground">
                  {label}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-5 overflow-hidden rounded-lg border border-border">
            <div className="bg-[#eef3ef] px-3 py-2 text-xs font-semibold">
              Visit queue
            </div>
            {[
              ["09:00", "Avery Patel", "Checked in"],
              ["09:30", "Morgan Lee", "Scheduled"],
              ["10:00", "Riley Chen", "Scheduled"],
            ].map(([time, patient, status]) => (
              <div
                key={patient}
                className="grid grid-cols-[2.5rem_1fr_auto] items-center gap-2 border-t border-border px-3 py-3 text-xs"
              >
                <span className="text-muted-foreground">{time}</span>
                <span className="font-medium">{patient}</span>
                <span className="rounded-full bg-[#dceee8] px-2 py-1 text-[10px] text-[#105451]">
                  {status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <figcaption className="sr-only">
        Illustrative clinic dashboard populated with synthetic records.
      </figcaption>
    </figure>
  );
}

export default function Home() {
  return (
    <>
      <section className="brand-night border-b border-border">
        <div className="wrap grid items-center gap-10 py-16 lg:grid-cols-[0.94fr_1.06fr] lg:gap-14 lg:py-28">
          <div>
            <p className="mb-5 flex items-center gap-2 text-sm font-semibold text-emerald-200">
              <span className="h-2 w-2 rounded-full bg-emerald-200" />{" "}
              Healthcare coordination platform
            </p>
            <h1 className="max-w-xl text-4xl leading-[1.1] font-bold tracking-[-0.045em] sm:text-5xl lg:text-[3.55rem]">
              One workspace for the{" "}
              <span className="text-emerald-200">whole patient visit.</span>
            </h1>
            <p className="mt-5 max-w-lg text-base leading-7 text-slate-200">
              Explore a clinician-led workflow that connects scheduling, patient
              intake and documentation. MedScribeAI is an academic prototype
              built for synthetic data.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild>
                <Link href="/demo">
                  Request a demo <ArrowRight size={16} />
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/product">Explore the product</Link>
              </Button>
            </div>
          </div>
          <WorkflowPreview />
        </div>
      </section>
      <section className="wrap py-14 sm:py-18">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Clinical intelligence
        </h2>
        <p className="mt-3 text-muted-foreground">
          Explore the manual workflows available today and the planned
          intelligence capabilities.
        </p>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {clinicalIntelligence.slice(0, 4).map(({ slug, title }) => (
            <li key={slug}>
              <Link
                href={`/clinical-intelligence#${slug}`}
                className="brand-panel flex h-full items-center justify-between gap-3 p-4 font-semibold hover:text-primary"
              >
                {title}
                <ArrowRight className="shrink-0" size={17} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
        <Link
          href="/product-tour"
          className="mt-5 inline-flex font-semibold text-primary underline"
        >
          Try the product walkthrough
        </Link>
      </section>
      <section className="wrap py-14 sm:py-18">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Built around the patient visit
        </h2>
        <div className="mt-7 grid gap-4 md:grid-cols-3">
          {capabilities.map(({ icon: Icon, title, text }) => (
            <article key={title} className="brand-panel p-6">
              <Icon className="text-primary" size={23} />
              <h3 className="mt-4 text-lg font-bold tracking-tight">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {text}
              </p>
            </article>
          ))}
        </div>
      </section>
      <section className="border-y border-border bg-white">
        <div className="wrap grid gap-10 py-14 md:grid-cols-2">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">
              A role for everyone on the care team
            </h2>
            <p className="mt-3 leading-7 text-muted-foreground">
              Platform operators approve clinics, administrators configure
              teams, receptionists coordinate visits, clinicians document care,
              and patients manage intake and view released records.
            </p>
            <Link
              className="mt-4 inline-block font-semibold text-primary underline"
              href="/solutions"
            >
              Explore workspaces
            </Link>
          </div>
          <div>
            <LockKeyhole className="mb-3 text-primary" />
            <h2 className="text-2xl font-bold tracking-tight">
              Privacy by design
            </h2>
            <p className="mt-3 leading-7 text-muted-foreground">
              The architecture uses organization-scoped access and reserves
              clinical record release for authorized clinicians.
            </p>
            <Link
              className="mt-4 inline-block font-semibold text-primary underline"
              href="/security"
            >
              Read the security approach
            </Link>
          </div>
        </div>
      </section>
      <section className="wrap py-14 sm:py-18">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
          From booking to a released record
        </h2>
        <ol className="mt-8 grid gap-6 md:grid-cols-4">
          {[
            [
              "Book and check in",
              "Reception schedules the visit and manages the branch queue.",
            ],
            [
              "Complete intake",
              "Patients share visit information through their portal.",
            ],
            [
              "Document the consultation",
              "Doctors write SOAP notes and prescriptions in their workstation.",
            ],
            [
              "Approve and release",
              "An authorized clinician decides what becomes available to the patient.",
            ],
          ].map(([title, detail]) => (
            <li key={title} className="border-t-2 border-primary pt-4">
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {detail}
              </p>
            </li>
          ))}
        </ol>
      </section>
      <section className="wrap py-14">
        <h2 className="text-2xl font-bold tracking-tight">
          Frequently asked questions
        </h2>
        <div className="mt-5 max-w-3xl">
          <details className="border-b border-border py-4">
            <summary className="cursor-pointer font-semibold">
              Can I use real patient data?
            </summary>
            <p className="mt-3 text-muted-foreground">
              Use synthetic data only. This prototype has no clinical
              validation.
            </p>
          </details>
          <details className="border-b border-border py-4">
            <summary className="cursor-pointer font-semibold">
              Does the workflow require an AI provider?
            </summary>
            <p className="mt-3 text-muted-foreground">
              The clinical workflow is designed for manual use. AI capabilities
              are planned and currently unavailable.
            </p>
          </details>
        </div>
        <div className="mt-8">
          <Button variant="outline" asChild>
            <Link href="/register">Create a patient account</Link>
          </Button>
        </div>
      </section>
    </>
  );
}
