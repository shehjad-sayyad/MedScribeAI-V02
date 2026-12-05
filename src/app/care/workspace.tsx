import { careUploadLimit } from "@/lib/care-upload-limit";
import { PatientRegistry, type RegistryEntry } from "./patient-registry";
import { VitalTrend } from "./vital-trends";
import { VisitHistoryPanel, type VisitHistoryEntry } from "./visit-history";
import {
  prescriptionFields,
  type PrescriptionFields,
} from "@/lib/prescription-fields";
import { TranscriptSegmentSearch } from "./transcript-segment-search";
import { TranscriptEditor } from "./transcript-editor";
import { VisitInterview, type InterviewRun } from "./interview";
import type { InterviewQuestion } from "@/lib/interview";
import {
  consultationLanguages,
  consultationLanguage,
} from "@/lib/clinical-language";
import { ClinicalSafety, type SafetyReview } from "./safety-review";
import { DiagnosisCoding, type Diagnosis } from "./diagnosis-coding";
import { ClinicalClaims, type Claim } from "./claims";
import { AppointmentCalendar } from "./appointment-calendar";
import { SoapCopy } from "./soap-copy";
import { DraftGuard } from "./draft-guard";
import {
  patientCopy,
  patientLanguages,
  type PatientLanguage,
} from "@/lib/patient-language";
import { selectPatientLanguage } from "@/app/patient/language";
import { QueueRefresh } from "./queue-refresh";
import { DocumentControls, RemoveRecording } from "./document-controls";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { Brand } from "@/components/brand";
import { saveCare } from "./actions";

const vitalFields = [
  ["systolic_mmhg", "Systolic pressure (mmHg)", 1, 400, 1],
  ["diastolic_mmhg", "Diastolic pressure (mmHg)", 1, 400, 1],
  ["pulse_bpm", "Pulse (beats/min)", 1, 400, 1],
  ["temperature_c", "Temperature (°C)", 1, 80, 0.1],
  ["oxygen_percent", "Oxygen saturation (%)", 0, 100, 1],
  ["respiratory_rate", "Respiratory rate (breaths/min)", 1, 300, 1],
  ["height_cm", "Height (cm)", 20, 300, 0.1],
  ["weight_kg", "Weight (kg)", 0.1, 700, 0.1],
] as const;
const vitalSources = {
  clinician_measured: "Clinician measured",
  patient_report: "Patient report",
  existing_record: "Existing record",
  not_documented: "Not documented",
};
const vitalColumns =
  "id, visit_id, recorded_at, systolic_mmhg, diastolic_mmhg, pulse_bpm, temperature_c, oxygen_percent, respiratory_rate, height_cm, weight_kg, bmi, measurement_source, replaces";
type VitalRow = {
  id: string;
  visit_id: string;
  recorded_at: string;
  bmi: number | null;
  measurement_source: keyof typeof vitalSources;
  replaces: string | null;
} & Record<(typeof vitalFields)[number][0], number | null>;

function VitalInputs({ row }: { row?: VitalRow }) {
  return (
    <>
      {row && <input type="hidden" name="previous" value={row.id} />}
      <label className="block text-sm">
        Measurement source
        <select
          name="measurement_source"
          className="field"
          defaultValue={row?.measurement_source ?? "clinician_measured"}
        >
          {Object.entries(vitalSources).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        {vitalFields.map(([name, label, min, max, step]) => (
          <label key={name} className="text-sm">
            {label}
            <input
              className="field"
              name={name}
              type="number"
              min={min}
              max={max}
              step={step}
              defaultValue={row?.[name] ?? undefined}
            />
          </label>
        ))}
      </div>
    </>
  );
}

function VitalMeasurements({ row }: { row: VitalRow }) {
  return (
    <dl className="grid grid-cols-2 gap-2 text-sm">
      {vitalFields
        .filter(([key]) => row[key] !== null)
        .map(([key, label]) => (
          <div key={key}>
            <dt>{label}</dt>
            <dd>{row[key]}</dd>
          </div>
        ))}
      {row.bmi !== null && (
        <div>
          <dt>BMI (kg/m²)</dt>
          <dd>{row.bmi}</dd>
        </div>
      )}
    </dl>
  );
}

type Route = "reception" | "patient" | "doctor";
type Context = {
  organization_id: string;
  clinic: string;
  timezone: string;
  branch_id: string;
  branch: string;
  role?: string;
  patient_id?: string;
};
type Visit = {
  id: string;
  patient_id: string;
  patient_name: string;
  patient_number: number;
  status: string;
  queue_token: number;
  checked_in_at: string | null;
  starts_at: string;
  doctor_id: string;
};
type Patient = {
  id: string;
  patient_number: number;
  name: string;
  email: string;
  phone: string;
  emergency_contact: string;
};
type Slot = {
  id: string;
  doctor_id: string;
  starts_at: string;
  ends_at: string;
};
type Doctor = { id: string; name: string };
export type RecordRow = {
  revision?: number;
  id: string;
  visit_id: string;
  version: number;
  status?: string;
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
  transcript?: string;
  medications?: PrescriptionFields[];
  medication: string;
  strength?: string;
  route?: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions: string;
  released_at?: string;
} & PrescriptionFields;
type Intake = {
  complaint: string;
  symptoms: string;
  duration: string;
  severity: number;
  medications: string;
  allergies: string;
  history: string;
};
type TranscriptSegment = {
  position: number;
  revision: number;
  speaker: string;
  elapsed_seconds: number | null;
  original_text: string;
  corrected_text: string | null;
  recorded_at: string;
};

export type CareQuery = {
  transcriptHistory?: string;
  vitalsFrom?: string;
  vitalsTo?: string;
  branch?: string;
  visit?: string;
  result?: string;
  q?: string;
  page?: string;
  visitPage?: string;
  clinician?: string;
  day?: string;
  view?: string;
  status?: string;
};

const roleByRoute = { reception: "RECEPTIONIST", doctor: "DOCTOR" };
const title = {
  reception: "Reception desk",
  patient: "Patient portal",
  doctor: "Clinical workstation",
};
const textBox = "mt-1 w-full rounded border border-border bg-white p-2";
const panel = "brand-panel space-y-3 p-4 sm:p-5";
const words = (value: string) => value.replaceAll("_", " ");
const labels = {
  waiting: "Check in",
  called: "Call patient",
  cancelled: "Cancel appointment",
  no_show: "Mark no-show",
  in_consultation: "Start consultation",
  completed: "Complete consultation",
  in_review: "Submit for review",
  approved: "Approve record",
  released: "Release to patient",
};
const resultMessages = {
  "claim-review":
    "Resolve each registered claim for the current draft before submitting for review.",
  claim:
    "Check the saved claim wording and citation. A supported claim needs an accessible source.",
  evidence:
    "Select a saved SOAP section and an available source. Supported reviews require evidence.",
  clinical:
    "Check required SOAP fields and medication details. Every medication must be unique within this prescription.",
  stale:
    "Another save changed this record. Review the latest draft before editing again.",
  saved: "Changes saved.",
  conflict:
    "This email is already registered or the appointment slot was taken.",
  unavailable:
    "This slot or transition is unavailable. Refresh and check the latest status.",
  failed: "The request could not be completed. Check your input and access.",
};

function Form({
  route,
  action,
  location,
  visit,
  children,
  label,
  autosaveRevision,
}: {
  route: Route;
  action: string;
  location: Context;
  visit?: string;
  children?: React.ReactNode;
  label: string;
  autosaveRevision?: number;
}) {
  return (
    <form
      action={saveCare}
      className="space-y-3"
      data-clinical-draft={action === "record" ? true : undefined}
    >
      {action === "record" && (
        <DraftGuard
          key={`${visit}-${autosaveRevision ?? "manual"}`}
          autosave={autosaveRevision !== undefined}
        />
      )}
      <input type="hidden" name="route" value={route} />
      <input type="hidden" name="action" value={action} />
      <input
        type="hidden"
        name="organization"
        value={location.organization_id}
      />
      <input type="hidden" name="location" value={location.branch_id} />
      {visit && <input type="hidden" name="visit" value={visit} />}
      {children}
      <Button>{label}</Button>
    </form>
  );
}

function Field({
  name,
  label,
  value,
  type = "text",
  required = false,
  max = 120,
}: {
  name: string;
  label: string;
  value?: string | number;
  type?: string;
  required?: boolean;
  max?: number;
}) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <input
        className={textBox}
        name={name}
        type={type}
        required={required}
        defaultValue={value}
        maxLength={max}
        min={type === "number" ? 0 : undefined}
        max={type === "number" ? 10 : undefined}
      />
    </label>
  );
}

function TextArea({
  name,
  label,
  value,
  required = false,
  max = 4000,
}: {
  name: string;
  label: string;
  value?: string;
  required?: boolean;
  max?: number;
}) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <textarea
        className={textBox}
        name={name}
        rows={3}
        maxLength={max}
        defaultValue={value}
        required={required}
      />
    </label>
  );
}

function Select({
  name,
  label,
  options,
  required = true,
}: {
  name: string;
  label: string;
  options: { id: string; name: string }[];
  required?: boolean;
}) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <select
        className={textBox}
        name={name}
        required={required}
        defaultValue=""
      >
        <option value="">
          {required ? "Select" : "Keep existing appointments"}
        </option>
        {options.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function PatientForm({
  location,
  patient,
}: {
  location: Context;
  patient?: Patient;
}) {
  return (
    <Form
      route="reception"
      action="patient"
      location={location}
      label={patient ? "Save patient profile" : "Register patient"}
    >
      {patient && <input type="hidden" name="patient" value={patient.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field name="name" label="Full name" value={patient?.name} required />
        {patient ? (
          <p className="self-center break-all text-sm">
            {patient.email}
            <input type="hidden" name="email" value={patient.email} />
          </p>
        ) : (
          <Field
            name="email"
            label="Patient account email"
            type="email"
            max={254}
            required
          />
        )}
        <Field name="phone" label="Phone" value={patient?.phone} max={60} />
        <Field
          name="emergency"
          label="Emergency contact"
          value={patient?.emergency_contact}
        />
      </div>
    </Form>
  );
}

function AvailabilityForm({
  route,
  location,
  doctors,
  user,
}: {
  route: "reception" | "doctor";
  location: Context;
  doctors: Doctor[];
  user: string;
}) {
  return (
    <section className={panel}>
      <h2 className="text-lg font-semibold">Add availability</h2>
      <Form route={route} action="slot" location={location} label="Add slot">
        {route === "doctor" ? (
          <input type="hidden" name="doctor" value={user} />
        ) : (
          <Select name="doctor" label="Doctor" options={doctors} />
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            name="start"
            label="Start (UTC)"
            type="datetime-local"
            required
          />
          <Field name="end" label="End (UTC)" type="datetime-local" required />
        </div>
      </Form>
    </section>
  );
}

function VisitAction({
  route,
  location,
  visit,
  next,
}: {
  route: Route;
  location: Context;
  visit: string;
  next: keyof typeof labels;
}) {
  return (
    <Form
      route={route}
      action="transition"
      location={location}
      visit={visit}
      label={labels[next]}
    >
      <input type="hidden" name="next" value={next} />
    </Form>
  );
}

function IntakeForm({
  location,
  visit,
  intake,
  language,
}: {
  location: Context;
  visit: Visit;
  intake: Intake | null;
  language: PatientLanguage;
}) {
  const copy = patientCopy[language];
  return (
    <section className={panel}>
      <h2 className="text-lg font-semibold">{copy.intake}</h2>
      {["booked", "waiting", "called"].includes(visit.status) ? (
        <Form
          route="patient"
          action="intake"
          location={location}
          visit={visit.id}
          label={copy.confirm}
        >
          <TextArea
            name="complaint"
            label={copy.complaint}
            value={intake?.complaint}
            max={2000}
            required
          />
          <TextArea
            name="symptoms"
            label={copy.symptoms}
            value={intake?.symptoms}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              name="duration"
              label={copy.duration}
              value={intake?.duration}
            />
            <Field
              name="severity"
              label={copy.severity}
              value={intake?.severity ?? 0}
              type="number"
              required
            />
          </div>
          <TextArea
            name="medications"
            label={copy.medications}
            value={intake?.medications}
          />
          <TextArea
            name="allergies"
            label={copy.allergies}
            value={intake?.allergies}
          />
          <TextArea
            name="history"
            label={copy.history}
            value={intake?.history}
          />
          <label className="block text-sm">
            <input type="checkbox" name="consent" required /> {copy.consent}
          </label>
        </Form>
      ) : (
        <p className="text-sm text-muted-foreground">
          Intake closes when the consultation starts.
        </p>
      )}
    </section>
  );
}

const soap = [
  ["subjective", "Subjective"],
  ["objective", "Objective"],
  ["assessment", "Assessment"],
  ["plan", "Plan"],
] as const;
export function RecordView({ record }: { record: RecordRow }) {
  return (
    <article className="space-y-3 break-words print:break-inside-avoid">
      <h3 className="font-semibold">Record version {record.version}</h3>
      {soap.map(([key, label]) => (
        <div key={key}>
          <h4 className="text-sm font-semibold">{label}</h4>
          <p className="whitespace-pre-wrap text-sm">{record[key]}</p>
        </div>
      ))}
      <PrescriptionItems record={record} />
    </article>
  );
}

export function hasPrescription(record: RecordRow) {
  return record.medications
    ? record.medications.length > 0
    : Boolean(record.medication);
}

export function PrescriptionItems({ record }: { record: RecordRow }) {
  return (record.medications ?? (record.medication ? [record] : [])).map(
    (item, index) => (
      <dl
        key={index}
        className="grid grid-cols-2 gap-2 border-t border-border pt-3 text-sm print:break-inside-avoid"
      >
        {prescriptionFields
          .filter(([key]) => item[key])
          .map(([key, label]) => (
            <div key={key}>
              <dt className="font-semibold">{label}</dt>
              <dd className="break-words">{item[key]}</dd>
            </div>
          ))}
      </dl>
    ),
  );
}

type EvidenceReview = {
  id: string;
  revision: number;
  section: string;
  reviewed_text: string;
  source_field: string;
  source_text: string | null;
  decision: string;
  explanation: string;
  reviewed_at: string;
};

type CosignHistory = {
  revision: number;
  decision: string | null;
  review_comment: string | null;
};
type CosignCandidate = { id: string; name: string };
type AssignmentDetails = {
  reviewer: string | null;
  history: { id: number; reason: string; happened_at: string }[];
};
function TranscriptSegmentForm({
  location,
  visit,
  position,
  segment,
}: {
  location: Context;
  visit: string;
  position: number;
  segment?: TranscriptSegment;
}) {
  return (
    <Form
      route="doctor"
      action="transcript-segment"
      location={location}
      visit={visit}
      label={segment ? "Save segment revision" : "Add transcript segment"}
    >
      <input type="hidden" name="position" value={position} />
      <input
        type="hidden"
        name="segment-revision"
        value={segment?.revision ?? 0}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">
          Speaker label
          <select
            name="speaker"
            className="field"
            defaultValue={segment?.speaker ?? "unknown"}
          >
            <option value="unknown">Unknown</option>
            <option value="clinician">Clinician</option>
            <option value="patient">Patient</option>
            <option value="interpreter">Interpreter</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label className="text-sm">
          Manual timestamp (elapsed seconds)
          <input
            name="elapsed"
            className="field"
            type="number"
            min={0}
            max={86400}
            defaultValue={segment?.elapsed_seconds ?? undefined}
          />
        </label>
      </div>
      {!segment && (
        <TextArea
          name="original"
          label="Original segment text"
          max={2000}
          required
        />
      )}
      {segment && (
        <TextArea
          name="correction"
          label="Corrected segment text"
          value={segment.corrected_text ?? ""}
          max={2000}
        />
      )}
    </Form>
  );
}

function DoctorRecord({
  location,
  visit,
  record,
  history,
  intake,
  evidence,
  claims,
  diagnoses,
  safetyReviews,
  documents,
  segments,
  prescriptionLimit,
  cosignCandidates,
  cosignHistory,
  assignment,
}: {
  location: Context;
  visit: Visit;
  record?: RecordRow;
  history: RecordRow[];
  intake: Intake | null;
  evidence: EvidenceReview[];
  claims: Claim[];
  diagnoses: Diagnosis[];
  safetyReviews: SafetyReview[];
  documents: Attachment[];
  segments: TranscriptSegment[];
  prescriptionLimit: number;
  cosignCandidates: CosignCandidate[];
  cosignHistory: CosignHistory[];
  assignment?: AssignmentDetails;
}) {
  const next =
    record?.status === "draft"
      ? "in_review"
      : record?.status === "in_review"
        ? "approved"
        : record?.status === "approved"
          ? "released"
          : null;
  return (
    <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <section id="encounter-documentation" className={`${panel} min-w-0`}>
        <h2 className="text-lg font-semibold">Clinical documentation</h2>
        {record && (
          <div>
            <p className="mb-3 text-sm capitalize text-muted-foreground">
              {words(record.status ?? "")}
            </p>
            <RecordView record={record} />
            <Link
              href={`/doctor/print/${record.id}`}
              className="mt-3 inline-block text-sm text-primary underline"
            >
              Open printable record
            </Link>
            {["approved", "released"].includes(record.status ?? "") &&
              hasPrescription(record) && (
                <Link
                  href={`/doctor/print/${record.id}?view=prescription`}
                  className="ml-4 inline-block text-sm text-primary underline"
                >
                  Open printable prescription
                </Link>
              )}
          </div>
        )}
        {record?.status !== "in_review" && (
          <details open={!record || record.status === "draft"}>
            <summary className="cursor-pointer font-semibold">
              {record && record.status !== "draft"
                ? "Create amendment"
                : "SOAP editor"}
            </summary>
            <Form
              route="doctor"
              action="record"
              location={location}
              visit={visit.id}
              label="Save draft"
              autosaveRevision={
                record?.status === "draft" ? record.revision : undefined
              }
            >
              <details className="rounded border border-border p-2 text-sm">
                <summary className="cursor-pointer font-medium">
                  SOAP template guidance
                </summary>
                <dl className="mt-2 space-y-2">
                  <div>
                    <dt className="font-semibold">Subjective</dt>
                    <dd>
                      Document the patient’s account and relevant history.
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold">Objective</dt>
                    <dd>
                      Enter observations or measurements collected during the
                      visit.
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold">Assessment</dt>
                    <dd>Record your own clinical assessment.</dd>
                  </div>
                  <div>
                    <dt className="font-semibold">Plan</dt>
                    <dd>Record your agreed next steps and follow-up.</dd>
                  </div>
                </dl>
              </details>
              <input
                type="hidden"
                name="version"
                value={record?.version ?? 0}
              />
              <input
                type="hidden"
                name="revision"
                value={record?.revision ?? 0}
              />
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {soap.map(([key, label]) => (
                  <div
                    key={key}
                    className="min-w-0 space-y-2 rounded-xl border border-border bg-background p-3"
                  >
                    <TextArea
                      name={key}
                      label={label}
                      value={record?.[key]}
                      max={10000}
                    />
                    <SoapCopy field={key} />
                  </div>
                ))}
              </div>
              <SoapCopy />
              <TranscriptEditor
                key={`${visit.id}-${record?.revision ?? 0}`}
                initialText={record?.transcript ?? ""}
              />
              <p className="text-sm text-muted-foreground">
                Clinic limit: {prescriptionLimit} medication entries.
              </p>
              {Array.from(
                {
                  length: Math.max(
                    prescriptionLimit,
                    record?.medications?.length ?? 0,
                  ),
                },
                (_, index) => (
                  <details
                    key={index}
                    open={index === 0 || Boolean(record?.medications?.[index])}
                  >
                    <summary className="cursor-pointer text-sm font-semibold">
                      Medication {index + 1}
                    </summary>
                    <p className="mt-2 text-sm text-muted-foreground">
                      If recording a quantity, enter a positive number and its
                      unit.
                    </p>
                    <fieldset className="mt-2 grid gap-3 sm:grid-cols-2">
                      {prescriptionFields.map(([key, label, max]) => (
                        <Field
                          key={key}
                          name={`${key}-${index}`}
                          label={label}
                          value={
                            record?.medications?.[index]?.[key] ??
                            (index === 0 ? record?.[key] : undefined)
                          }
                          max={max}
                        />
                      ))}
                    </fieldset>
                  </details>
                ),
              )}
            </Form>
          </details>
        )}
        {history.length > 1 && (
          <details>
            <summary className="cursor-pointer font-semibold">
              Version history
            </summary>
            <div className="mt-3 space-y-4">
              {history.slice(1).map((row) => (
                <RecordView key={row.id} record={row} />
              ))}
            </div>
          </details>
        )}
      </section>
      <aside
        id="encounter-review"
        className={`${panel} min-w-0`}
        aria-label="Clinical review"
      >
        <h2 className="text-lg font-semibold">Clinical review</h2>
        {record && (
          <section className="space-y-3 rounded-lg border border-border bg-background p-4">
            <h3 className="font-semibold">Manual evidence review</h3>
            <p className="text-sm text-muted-foreground">
              Review a saved SOAP section against the original visit material.
              Reviews belong to the saved revision.
            </p>
            {!intake && !record.transcript && (
              <p className="text-sm">
                Visit intake and transcript are missing.
              </p>
            )}
            {(record.status === "draft" || record.status === "in_review") && (
              <Form
                route="doctor"
                action="evidence"
                location={location}
                visit={visit.id}
                label="Save evidence review"
              >
                <input type="hidden" name="record" value={record.id} />
                <input type="hidden" name="revision" value={record.revision} />
                <div className="grid gap-3 sm:grid-cols-3">
                  <Select
                    name="section"
                    label="SOAP section"
                    options={soap
                      .filter(([key]) => record[key].trim())
                      .map(([id, name]) => ({ id, name }))}
                  />
                  <Select
                    name="source"
                    label="Evidence source"
                    options={[
                      { id: "none", name: "No source available" },
                      ...(
                        [
                          "complaint",
                          "symptoms",
                          "history",
                          "allergies",
                          "medications",
                        ] as const
                      )
                        .filter((key) => intake?.[key]?.trim())
                        .map((id) => ({ id, name: `Intake · ${id}` })),
                      ...(record.transcript?.trim()
                        ? [{ id: "transcript", name: "Manual transcript" }]
                        : []),
                    ]}
                  />
                  <Select
                    name="decision"
                    label="Review decision"
                    options={[
                      "supported",
                      "unsupported",
                      "contradictory",
                      "uncertain",
                      "not_yet_verified",
                    ].map((id) => ({ id, name: words(id) }))}
                  />
                </div>
                <TextArea name="explanation" label="Review notes" max={1000} />
              </Form>
            )}
            {evidence.length > 0 && (
              <ul className="divide-y divide-border">
                {evidence.map((item) => (
                  <li key={item.id} className="py-2 text-sm">
                    <details>
                      <summary className="cursor-pointer capitalize">
                        {item.section} · {words(item.decision)} ·{" "}
                        {item.revision === record.revision
                          ? "current revision"
                          : `revision ${item.revision}`}
                      </summary>
                      <p className="mt-2 text-muted-foreground">
                        <time dateTime={item.reviewed_at}>
                          {item.reviewed_at.slice(0, 10)}
                        </time>
                      </p>
                      <p className="mt-2 whitespace-pre-wrap break-words">
                        {item.reviewed_text}
                      </p>
                      {item.source_text && (
                        <blockquote className="mt-2 whitespace-pre-wrap break-words border-l-2 border-primary pl-3">
                          {item.source_field}: {item.source_text}
                        </blockquote>
                      )}
                      {item.explanation && (
                        <p className="mt-2 whitespace-pre-wrap break-words">
                          {item.explanation}
                        </p>
                      )}
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {record && (
          <ClinicalClaims
            branch={location.branch_id}
            visit={visit.id}
            record={record.id}
            revision={record.revision ?? 0}
            draft={record.status === "draft"}
            claims={claims}
            documents={documents}
            segments={segments}
          />
        )}
        {record && (
          <DiagnosisCoding
            diagnoses={diagnoses}
            claims={claims}
            record={record.id}
            visit={visit.id}
            branch={location.branch_id}
            revision={record.revision ?? 0}
            draft={record.status === "draft"}
          />
        )}
        {record && (
          <ClinicalSafety
            reviews={safetyReviews}
            claims={claims}
            record={record.id}
            visit={visit.id}
            branch={location.branch_id}
            revision={record.revision ?? 0}
            draft={record.status === "draft"}
          />
        )}
        {record?.status === "draft" && (
          <section className="space-y-2 rounded-lg border border-border p-4">
            <h3 className="font-semibold">Draft completeness</h3>
            <p className="text-sm text-muted-foreground">
              Checks whether saved fields and registered claim reviews are
              present.
            </p>
            <ul className="space-y-1 text-sm">
              {soap.map(([key, label]) => (
                <li key={key}>
                  {label}: {record[key].trim() ? "Documented" : "Missing"}
                </li>
              ))}
              <li>Visit intake: {intake ? "Available" : "Missing"}</li>
              <li>
                Registered claims:{" "}
                {claims.length
                  ? claims.filter((claim) =>
                      claim.care_claim_reviews.some(
                        (review) => review.revision === record.revision,
                      ),
                    ).length +
                    " of " +
                    claims.length +
                    " reviewed in this revision"
                  : "None registered"}
              </li>
            </ul>
          </section>
        )}
        {cosignHistory.length > 0 && (
          <section className="space-y-2 border-t border-border pt-3">
            <h3 className="font-semibold">Independent review history</h3>
            <ul className="space-y-2 text-sm">
              {cosignHistory.map((item) => (
                <li key={item.revision}>
                  Revision {item.revision} ·{" "}
                  {item.decision?.replaceAll("_", " ") ?? "Pending review"}
                  {item.review_comment && (
                    <p className="whitespace-pre-wrap break-words">
                      {item.review_comment}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
        {assignment?.history.length ? (
          <details className="border-t border-border pt-3">
            <summary className="cursor-pointer text-sm font-semibold">
              Reviewer reassignment history
            </summary>
            <ul className="space-y-2 text-sm">
              {assignment.history.map((item) => (
                <li key={item.id}>
                  <time dateTime={item.happened_at}>
                    {item.happened_at.slice(0, 10)}
                  </time>{" "}
                  · {item.reason}
                </li>
              ))}
            </ul>
          </details>
        ) : null}
        {record?.status === "in_review" && assignment?.reviewer && (
          <section className="space-y-2 rounded-lg border border-border p-4">
            <h3 className="font-semibold">Reassign independent reviewer</h3>
            <p className="text-sm text-muted-foreground">
              Use this when the assigned doctor is unavailable. The previous
              reviewer loses access immediately.
            </p>
            {cosignCandidates.some(
              (candidate) => candidate.id !== assignment.reviewer,
            ) ? (
              <Form
                route="doctor"
                action="cosign-reassign"
                location={location}
                visit={visit.id}
                label="Reassign reviewer"
              >
                <input type="hidden" name="record" value={record.id} />
                <input type="hidden" name="revision" value={record.revision} />
                <input type="hidden" name="prior" value={assignment.reviewer} />
                <Select
                  name="reviewer"
                  label="Replacement reviewer"
                  options={cosignCandidates.filter(
                    (candidate) => candidate.id !== assignment.reviewer,
                  )}
                />
                <TextArea
                  name="reason"
                  label="Reassignment reason"
                  required
                  max={500}
                />
              </Form>
            ) : (
              <p className="text-sm">
                No other eligible doctor is available in this branch.
              </p>
            )}
          </section>
        )}
        {record?.status === "draft" && cosignCandidates.length > 0 && (
          <Form
            route="doctor"
            action="cosign-submit"
            location={location}
            visit={visit.id}
            label="Assign independent review"
          >
            <input type="hidden" name="record" value={record.id} />
            <input type="hidden" name="revision" value={record.revision} />
            <Select
              name="reviewer"
              label="Independent reviewer"
              options={cosignCandidates}
            />
          </Form>
        )}
        {next &&
          record &&
          !(
            next === "approved" &&
            cosignHistory.some(
              (item) =>
                item.revision === record.revision && item.decision === null,
            )
          ) && (
            <Form
              route="doctor"
              action="advance"
              location={location}
              visit={visit.id}
              label={labels[next]}
            >
              <input type="hidden" name="next" value={next} />
              <input type="hidden" name="record" value={record.id} />
              <input type="hidden" name="revision" value={record.revision} />
            </Form>
          )}
      </aside>
    </div>
  );
}

type Attachment = { path: string; category: string; created_at: string };

function Documents({
  attachments,
  visit,
  doctor,
}: {
  attachments: Attachment[];
  visit: Visit;
  doctor: boolean;
}) {
  const open = ["booked", "waiting", "called"].includes(visit.status);
  return (
    <section className={panel}>
      <h2 className="text-lg font-semibold">
        {doctor ? "Private documents and audio" : "My private documents"}
      </h2>
      {attachments.length ? (
        <ul className="space-y-2">
          {attachments.map((file) => (
            <li
              key={file.path}
              className="flex flex-wrap items-center justify-between gap-2"
            >
              <a
                className="text-primary underline"
                href={`/api/care/documents?path=${encodeURIComponent(file.path)}`}
              >
                Download {file.category} · {file.created_at.slice(0, 10)}
              </a>
              {doctor && file.category === "recording" && (
                <RemoveRecording path={file.path} />
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          No attachments for this appointment.
        </p>
      )}
      {doctor
        ? visit.status === "in_consultation" && (
            <DocumentControls
              visit={visit.id}
              maxBytes={careUploadLimit()}
              recording
            />
          )
        : open && (
            <DocumentControls visit={visit.id} maxBytes={careUploadLimit()} />
          )}
    </section>
  );
}

export async function CareWorkspace({
  route,
  query,
  language = "en",
}: {
  route: Route;
  query: CareQuery;
  language?: PatientLanguage;
}) {
  const copy = patientCopy[language];
  const client = await createClient();
  if (!client) redirect("/login");
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) redirect("/login");
  const scope = await client.rpc(
    route === "patient" ? "care_portal_locations" : "care_locations",
  );
  if (scope.error) throw new Error("Care workspace access could not be loaded");
  const locations = ((scope.data ?? []) as Context[]).filter(
    (location) => route === "patient" || location.role === roleByRoute[route],
  );
  const location =
    locations.find((item) => item.branch_id === query.branch) ??
    (!query.branch ? locations[0] : undefined);
  if (!location) {
    if (query.branch || route !== "patient") notFound();
    return (
      <section className="wrap space-y-4 py-12">
        <h1 className="text-3xl font-bold">Patient portal</h1>
        <p>
          Ask your clinic to register your verified account email. Your clinic
          and appointments will appear here.
        </p>
        <Link href="/workspace" className="text-primary underline">
          Account workspace
        </Link>
      </section>
    );
  }
  const routeUrl = (visit?: string) =>
    `/${route}?branch=${location.branch_id}${visit ? `&visit=${visit}` : ""}`;
  const pageNumber = z.coerce
    .number()
    .int()
    .min(1)
    .max(10000)
    .catch(1)
    .parse(query.page ?? 1);
  const offset = (pageNumber - 1) * 20;
  let patientQuery = client
    .from("care_patients")
    .select("id,patient_number,name,email,phone,emergency_contact", {
      count: "exact",
    })
    .eq("organization_id", location.organization_id)
    .eq("branch_id", location.branch_id)
    .order("name")
    .order("id")
    .range(offset, offset + 19);
  const search =
    typeof query.q === "string" ? query.q.trim().slice(0, 120) : "";
  if (search)
    patientQuery = patientQuery.ilike(
      "name",
      `%${search.replace(/[\\%_]/g, "\\$&")}%`,
    );
  const appointmentPage = z.coerce
    .number()
    .int()
    .min(1)
    .max(10000)
    .catch(1)
    .parse(query.visitPage ?? 1);
  const appointmentOffset = (appointmentPage - 1) * 20;
  const clinician =
    route === "reception" && z.uuid().safeParse(query.clinician).success
      ? query.clinician
      : undefined;
  const visitFields =
    "id,patient_id,patient_name,patient_number,status,queue_token,checked_in_at,starts_at,doctor_id";
  let appointmentQuery = client
    .from("care_visit_list")
    .select(visitFields, { count: "exact" })
    .eq("organization_id", location.organization_id)
    .eq("branch_id", location.branch_id)
    .order("starts_at", { ascending: false })
    .order("id")
    .range(appointmentOffset, appointmentOffset + 19);
  if (clinician) appointmentQuery = appointmentQuery.eq("doctor_id", clinician);
  const [
    patientsResponse,
    visitsResponse,
    slotsResponse,
    doctorResponse,
    releasedResponse,
  ] = await Promise.all([
    route === "reception"
      ? patientQuery
      : route === "patient"
        ? client
            .from("care_patients")
            .select("id,patient_number,name,email,phone,emergency_contact")
            .eq("id", location.patient_id!)
        : Promise.resolve(null),
    appointmentQuery,
    route !== "doctor"
      ? client.rpc("care_open_slots", {
          target: location.organization_id,
          branch: location.branch_id,
        })
      : Promise.resolve(null),
    route !== "doctor"
      ? client.rpc("care_doctors", {
          target: location.organization_id,
          branch: location.branch_id,
        })
      : Promise.resolve(null),
    route === "patient"
      ? client.rpc("care_released_record_items")
      : Promise.resolve(null),
  ]);
  if (
    [
      patientsResponse,
      visitsResponse,
      slotsResponse,
      doctorResponse,
      releasedResponse,
    ].some((result) => result?.error)
  )
    throw new Error("Care workspace data could not be loaded");
  const patients = (patientsResponse?.data ?? []) as Patient[];
  const visits = (visitsResponse.data ?? []) as Visit[];
  const slots = (slotsResponse?.data ?? []) as Slot[];
  const doctors = (doctorResponse?.data ?? []) as Doctor[];
  const selectedId = z.uuid().safeParse(query.visit);
  const detail =
    selectedId.success && route !== "reception"
      ? await client
          .from("care_visit_list")
          .select(
            "id,patient_id,patient_name,patient_number,status,queue_token,checked_in_at,starts_at,doctor_id",
          )
          .eq("id", selectedId.data)
          .eq("organization_id", location.organization_id)
          .eq("branch_id", location.branch_id)
          .maybeSingle()
      : null;
  if (detail?.error) throw new Error("Appointment could not be loaded");
  const selected = detail?.data as Visit | undefined;
  if (query.visit && route !== "reception" && !selected) notFound();
  const [
    intakeResponse,
    recordResponse,
    demographicsResponse,
    documentsResponse,
    previousResponse,
    timelineResponse,
  ] = selected
    ? await Promise.all([
        client
          .from("care_intake")
          .select(
            "complaint,symptoms,duration,severity,medications,allergies,history",
          )
          .eq("visit_id", selected.id)
          .maybeSingle(),
        route === "doctor"
          ? client
              .from("care_records")
              .select("*")
              .eq("visit_id", selected.id)
              .order("version", { ascending: false })
              .limit(20)
          : Promise.resolve(null),
        route === "doctor"
          ? client
              .from("care_patients")
              .select("id,patient_number,name,email,phone,emergency_contact")
              .eq("id", selected.patient_id)
              .maybeSingle()
          : Promise.resolve(null),
        client.rpc("care_document_list", { visit: selected.id }),
        route === "doctor"
          ? client
              .from("care_visit_list")
              .select("id,starts_at,status")
              .eq("organization_id", location.organization_id)
              .eq("patient_id", selected.patient_id)
              .lt("starts_at", selected.starts_at)
              .order("starts_at", { ascending: false })
              .limit(5)
          : Promise.resolve(null),
        route === "doctor"
          ? client.rpc("care_visit_timeline", { visit: selected.id })
          : Promise.resolve(null),
      ])
    : [null, null, null, null, null, null];
  if (
    [
      intakeResponse,
      recordResponse,
      demographicsResponse,
      documentsResponse,
      previousResponse,
      timelineResponse,
    ].some((result) => result?.error)
  )
    throw new Error("Visit documentation could not be loaded");
  const prescriptionPolicy =
    route === "doctor" && selected
      ? await client.rpc("care_prescription_limit", { visit: selected.id })
      : null;
  if (prescriptionPolicy?.error)
    throw new Error("Prescription policy could not be loaded");
  const prescriptionLimit = Number(prescriptionPolicy?.data ?? 5);
  const intake = intakeResponse?.data as Intake | null;
  const history = (recordResponse?.data ?? []) as RecordRow[];
  const registry =
    route === "doctor" &&
    selected &&
    ["in_consultation", "completed"].includes(selected.status)
      ? await client.rpc("care_patient_registry_for_visit", {
          visit: selected.id,
        })
      : null;
  if (registry?.error)
    throw new Error(
      "Patient medication and allergy registry could not be loaded",
    );
  const visitHistory =
    route === "doctor" && selected
      ? await client
          .from("care_visit_history_entries")
          .select(
            "id,category,status,source,details,recorded_by,recorded_at,replaces",
          )
          .eq("visit_id", selected.id)
          .order("recorded_at", { ascending: false })
          .order("id")
          .limit(40)
      : null;
  if (visitHistory?.error)
    throw new Error("Structured history could not be loaded");

  const transcriptPosition =
    typeof query.transcriptHistory === "string" &&
    /^[1-9]\d{0,2}$/.test(query.transcriptHistory)
      ? Number(query.transcriptHistory)
      : null;
  const [transcriptResponse, transcriptVersionsResponse] =
    route === "doctor" && selected
      ? await Promise.all([
          client.rpc("care_current_transcript_segments", {
            visit: selected.id,
          }),
          transcriptPosition
            ? client
                .from("care_transcript_segments")
                .select("*")
                .eq("visit_id", selected.id)
                .eq("position", transcriptPosition)
                .order("revision", { ascending: false })
                .limit(20)
            : null,
        ])
      : [null, null];
  if (transcriptResponse?.error || transcriptVersionsResponse?.error)
    throw new Error("Transcript segments could not be loaded");
  const transcriptSegments = (transcriptResponse?.data ??
    []) as TranscriptSegment[];
  const transcriptVersions = (transcriptVersionsResponse?.data ??
    []) as TranscriptSegment[];
  const nextTranscriptPosition = (transcriptSegments.at(-1)?.position ?? 0) + 1;
  const transcriptEditable = !history.some((record) =>
    ["in_review", "approved", "released"].includes(record.status ?? ""),
  );

  const [candidateResponse, cosignResponse, assignmentResponse] =
    route === "doctor" && selected && history[0]
      ? await Promise.all([
          ["draft", "in_review"].includes(history[0].status ?? "")
            ? client.rpc("care_cosign_candidates", { visit: selected.id })
            : null,
          client.rpc("care_cosign_history", { record: history[0].id }),
          client.rpc("care_cosign_assignment_details", {
            record: history[0].id,
          }),
        ])
      : [null, null, null];
  if (
    candidateResponse?.error ||
    cosignResponse?.error ||
    assignmentResponse?.error
  )
    throw new Error("Independent review details could not be loaded");

  const vitalRecords =
    route === "doctor" && selected
      ? await client
          .from("care_visit_vitals")
          .select(vitalColumns)
          .eq("visit_id", selected.id)
          .order("recorded_at", { ascending: false })
          .order("id")
          .limit(10)
      : null;
  const currentVitals = (vitalRecords?.data ?? []) as VitalRow[];
  const supersededVitals = new Set(
    currentVitals.flatMap((row) => row.replaces ?? []),
  );
  const previousVisitIds = (previousResponse?.data ?? []).map(
    (visit) => visit.id,
  );
  const previousVitals =
    route === "doctor" && previousVisitIds.length
      ? await client
          .from("care_visit_vitals")
          .select(vitalColumns)
          .in("visit_id", previousVisitIds)
          .order("recorded_at", { ascending: false })
          .order("id")
          .limit(25)
      : null;
  if (previousVitals?.error)
    throw new Error("Prior vitals could not be loaded");
  const latestPriorVitals = new Map<string, VitalRow>();
  for (const row of (previousVitals?.data ?? []) as VitalRow[]) {
    if (!latestPriorVitals.has(row.visit_id))
      latestPriorVitals.set(row.visit_id, row);
  }
  const latestCurrentVitals = currentVitals.find(
    (row) => !supersededVitals.has(row.id),
  );
  const vitalsFrom = z.iso.date().safeParse(query.vitalsFrom).data;
  const vitalsTo = z.iso.date().safeParse(query.vitalsTo).data;
  const invalidVitalsRange = Boolean(
    (query.vitalsFrom && !vitalsFrom) ||
    (query.vitalsTo && !vitalsTo) ||
    (vitalsFrom && vitalsTo && vitalsFrom > vitalsTo),
  );
  const insideVitalsRange = ({ recorded_at }: VitalRow) => {
    const utcDay = new Date(recorded_at).toISOString().slice(0, 10);
    return (
      !invalidVitalsRange &&
      (!vitalsFrom || utcDay >= vitalsFrom) &&
      (!vitalsTo || utcDay <= vitalsTo)
    );
  };
  const trendRows = [
    ...latestPriorVitals.values(),
    ...(latestCurrentVitals ? [latestCurrentVitals] : []),
  ]
    .filter(insideVitalsRange)
    .sort(
      (first, second) =>
        Date.parse(first.recorded_at) - Date.parse(second.recorded_at),
    );
  const trends = [
    ...vitalFields.map(([key, label]) => [key, label] as const),
    ["bmi", "BMI (kg/m²)"] as const,
  ]
    .map(([key, label]) => ({
      key,
      label,
      readings: trendRows.flatMap((row) => {
        const value = row[key];
        return value === null
          ? []
          : [
              {
                id: row.id,
                measuredAt: row.recorded_at,
                value,
                source: vitalSources[row.measurement_source],
              },
            ];
      }),
    }))
    .filter(({ readings }) => readings.length >= 2);
  if (vitalRecords?.error)
    throw new Error("Visit observations could not be loaded");

  const interviewResult =
    selected && route !== "reception"
      ? await client.rpc("care_interview_history", { visit: selected.id })
      : null;
  if (interviewResult?.error)
    throw new Error("Interview history could not be loaded");
  const interviewHistory = (interviewResult?.data ?? []) as InterviewRun[];
  const interviewBank = interviewResult
    ? await (
        interviewHistory[0]
          ? client
              .from("care_interview_banks")
              .select("version,questions")
              .eq("version", interviewHistory[0].bank_version)
          : client
              .from("care_interview_banks")
              .select("version,questions")
              .order("version", { ascending: false })
              .limit(1)
      ).maybeSingle()
    : null;
  if (interviewBank?.error)
    throw new Error("Interview question bank could not be loaded");

  const languageResponse =
    route === "doctor" && selected
      ? await client
          .from("care_consultation_language")
          .select("language")
          .eq("visit_id", selected.id)
          .maybeSingle()
      : null;
  if (languageResponse?.error)
    throw new Error("Consultation language could not be loaded");
  const spokenLanguage =
    consultationLanguage.safeParse(languageResponse?.data?.language).data ??
    "und";

  const evidenceResponse =
    route === "doctor" && history[0]
      ? await client
          .from("care_evidence_reviews")
          .select(
            "id,revision,section,reviewed_text,source_field,source_text,decision,explanation,reviewed_at",
          )
          .eq("record_id", history[0].id)
          .order("reviewed_at", { ascending: false })
          .limit(15)
      : null;
  const claimResponse =
    route === "doctor" && history[0]
      ? await client
          .from("care_claims")
          .select(
            "id,section,claim_text,care_claim_reviews(id,revision,decision,source_kind,source_locator,source_excerpt,correction,document_page,span_start,note,reviewed_at)",
          )
          .eq("record_id", history[0].id)
          .order("created_at")
      : null;
  const diagnosisResponse =
    route === "doctor" && history[0]
      ? await client
          .from("care_diagnosis_codes")
          .select(
            "id,record_revision,code,description,system,terminology_version,claim_id,replaces,confirmed_at",
          )
          .eq("record_id", history[0].id)
          .order("confirmed_at", { ascending: false })
          .limit(50)
      : null;
  const safetyReviewResponse =
    route === "doctor" && history[0]
      ? await client
          .from("care_safety_reviews")
          .select(
            "id,record_revision,category,status,source,explanation,claim_id,resolution,reviewed_at",
          )
          .eq("record_id", history[0].id)
          .order("reviewed_at", { ascending: false })
          .limit(50)
      : null;
  if (safetyReviewResponse?.error)
    throw new Error("Clinical safety history could not be loaded");
  if (diagnosisResponse?.error)
    throw new Error("Diagnosis coding history could not be loaded");
  if (claimResponse?.error)
    throw new Error("Clinical claim history could not be loaded");
  if (evidenceResponse?.error)
    throw new Error("Evidence review history could not be loaded");

  const templateResult =
    route === "doctor" && selected
      ? await client
          .from("clinical_templates")
          .select("id,name,guidance")
          .eq("organization_id", location.organization_id)
          .eq("active", true)
          .order("name")
          .limit(25)
      : null;
  if (templateResult?.error)
    throw new Error("Clinical templates could not be loaded");
  const demographics = demographicsResponse?.data as Patient | null;
  const attachments = (documentsResponse?.data ?? []) as Attachment[];
  const date = new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: location.timezone,
  });
  const slotOptions = slots.map((slot) => ({
    id: slot.id,
    name: `${date.format(new Date(slot.starts_at))} · ${doctors.find((doctor) => doctor.id === slot.doctor_id)?.name ?? "Doctor"}`,
  }));
  const [queueData, activity] =
    route !== "patient"
      ? await Promise.all([
          client
            .from("care_visit_list")
            .select(
              "id,patient_id,patient_name,patient_number,status,queue_token,checked_in_at,starts_at,doctor_id",
            )
            .eq("organization_id", location.organization_id)
            .eq("branch_id", location.branch_id)
            .in("status", ["waiting", "called", "in_consultation"])
            .order("checked_in_at")
            .order("id")
            .limit(100),
          client
            .rpc("care_branch_activity", {
              target: location.organization_id,
              branch: location.branch_id,
            })
            .maybeSingle(),
        ])
      : [null, null];
  if (queueData?.error || activity?.error)
    throw new Error("Queue activity could not be loaded");
  const queue = ((queueData?.data ?? []) as Visit[]).filter(
    (visit) => !clinician || visit.doctor_id === clinician,
  );
  const metrics = activity?.data as {
    appointments: number;
    waiting: number;
    arrived: number;
    completed: number;
    cancelled: number;
    available_doctors: number;
  } | null;
  const pageHref = (next: number) =>
    `${routeUrl()}&page=${next}${search ? `&q=${encodeURIComponent(search)}` : ""}`;
  const appointmentHref = (next: number) =>
    `${routeUrl()}&visitPage=${next}${clinician ? `&clinician=${clinician}` : ""}`;
  const status =
    typeof query.result === "string" &&
    Object.hasOwn(resultMessages, query.result)
      ? resultMessages[query.result as keyof typeof resultMessages]
      : null;

  return (
    <div className="wrap space-y-6 py-8">
      <header className="brand-night space-y-5 rounded-2xl p-5 sm:p-7 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Brand size="small" mode="dark" />
          <Link
            href="/workspace/notifications"
            className="text-sm text-emerald-200 underline"
          >
            Notifications
          </Link>
          {route === "doctor" && (
            <Link
              href="/doctor/reviews"
              className="text-sm text-primary underline"
            >
              Pending independent reviews
            </Link>
          )}
          <Link
            href="/workspace"
            className="text-sm text-emerald-200 underline"
          >
            Account workspace
          </Link>
        </div>
        <div>
          <p className="text-sm text-slate-200">
            {location.clinic} · {location.branch} · {location.timezone}
          </p>
          <h1 className="text-3xl font-bold">
            {route === "patient" ? copy.portal : title[route]}
          </h1>
        </div>
        {locations.length > 1 && (
          <nav aria-label="Clinic branches" className="flex flex-wrap gap-3">
            {locations.map((item) => (
              <Link
                key={item.branch_id}
                href={`/${route}?branch=${item.branch_id}`}
                aria-current={
                  item.branch_id === location.branch_id ? "page" : undefined
                }
                className="rounded border border-border px-2 py-1 text-sm text-emerald-200"
              >
                {item.clinic} · {item.branch}
              </Link>
            ))}
          </nav>
        )}
      </header>
      {route === "reception" && (
        <AppointmentCalendar
          client={client}
          organization={location.organization_id}
          branch={location.branch_id}
          timezone={location.timezone}
          day={query.day}
          view={query.view}
          clinician={clinician}
          status={query.status}
          doctors={doctors}
          slots={slots}
        />
      )}
      {route === "patient" && (
        <form
          action={selectPatientLanguage}
          className="flex flex-wrap items-center gap-3 print:hidden"
        >
          <label className="text-sm">
            Language / भाषा{" "}
            <select
              name="language"
              className="ml-2 rounded border border-border bg-white p-2"
              defaultValue={language}
            >
              {Object.entries(patientLanguages).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <Button variant="outline">Apply language</Button>
        </form>
      )}
      {selected && route !== "reception" && interviewBank?.data && (
        <VisitInterview
          key={`${selected.id}-${interviewHistory[0]?.id ?? 0}`}
          branch={location.branch_id}
          visit={selected.id}
          route={route}
          language={language}
          editable={(route === "patient"
            ? ["booked", "waiting", "called"]
            : ["in_consultation", "completed"]
          ).includes(selected.status)}
          bank={
            interviewBank.data as {
              version: number;
              questions: InterviewQuestion[];
            }
          }
          history={interviewHistory}
        />
      )}
      {status && (
        <p role="status" className="rounded border border-border bg-white p-3">
          {status}
        </p>
      )}

      {metrics && (
        <section className={panel}>
          <h2 className="text-lg font-semibold">Today at this branch</h2>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {[
              ["Appointments", metrics.appointments],
              ["Waiting", metrics.waiting],
              ["Checked in", metrics.arrived],
              ["Completed", metrics.completed],
              ["Cancelled", metrics.cancelled],
              ...(route === "reception"
                ? [["Doctors with open slots", metrics.available_doctors]]
                : []),
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="text-xl font-bold">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {route === "reception" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <section className={panel}>
            <h2 className="text-lg font-semibold">Patient registration</h2>
            <PatientForm location={location} />
          </section>
          <AvailabilityForm
            route={route}
            location={location}
            doctors={doctors}
            user={user.id}
          />
          <section className={panel}>
            <h2 className="text-lg font-semibold">Patient directory</h2>
            <form className="flex items-end gap-2">
              <input type="hidden" name="branch" value={location.branch_id} />
              <Field name="q" label="Find patients by name" value={search} />
              <Button variant="outline">Search</Button>
            </form>
            {!patients.length && <p className="text-sm">No patients found.</p>}
            {patients.map((patient) => (
              <details
                key={patient.id}
                className="rounded border border-border p-3"
              >
                <summary className="cursor-pointer font-medium">
                  {patient.name} · #{patient.patient_number}
                </summary>
                <PatientForm location={location} patient={patient} />
              </details>
            ))}
            <nav
              className="flex gap-4 text-sm text-primary"
              aria-label="Patient pages"
            >
              {pageNumber > 1 && (
                <Link href={pageHref(pageNumber - 1)}>Previous</Link>
              )}
              {(patientsResponse?.count ?? 0) > offset + 20 && (
                <Link href={pageHref(pageNumber + 1)}>Next</Link>
              )}
            </nav>
          </section>
          <section id="booking" className={panel}>
            <h2 className="text-lg font-semibold">Book or reschedule</h2>
            {!slots.length ? (
              <p className="text-sm">
                Add doctor availability to offer a slot.
              </p>
            ) : (
              <Form
                route={route}
                action="book"
                location={location}
                label="Save appointment"
              >
                <Select
                  name="patient"
                  label="Patient from this page"
                  options={patients.map((patient) => ({
                    id: patient.id,
                    name: patient.name,
                  }))}
                />
                <Select
                  name="slot"
                  label="Available slot"
                  options={slotOptions}
                />
                <Select
                  name="replace"
                  label="Replace a booked appointment"
                  options={visits
                    .filter((visit) => visit.status === "booked")
                    .map((visit) => ({
                      id: visit.id,
                      name: `${visit.patient_name} · ${date.format(new Date(visit.starts_at))}`,
                    }))}
                  required={false}
                />
              </Form>
            )}
          </section>
        </div>
      )}

      {route === "patient" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <section className={panel}>
            <h2 className="text-lg font-semibold">{copy.profile}</h2>
            <p>
              {patients[0]?.name} · #{patients[0]?.patient_number}
            </p>
            <p className="break-all text-sm text-muted-foreground">
              {patients[0]?.email}
            </p>
          </section>
          <section className={panel}>
            <h2 className="text-lg font-semibold">{copy.booking}</h2>
            {!slots.length ? (
              <p className="text-sm">
                No slots are currently available for this branch.
              </p>
            ) : (
              <Form
                route={route}
                action="book"
                location={location}
                label="Book appointment"
              >
                <input
                  type="hidden"
                  name="patient"
                  value={location.patient_id}
                />
                <Select
                  name="slot"
                  label="Available doctor and time"
                  options={slotOptions}
                />
                <Select
                  name="replace"
                  label="Reschedule an existing booking"
                  options={visits
                    .filter((visit) => visit.status === "booked")
                    .map((visit) => ({
                      id: visit.id,
                      name: date.format(new Date(visit.starts_at)),
                    }))}
                  required={false}
                />
              </Form>
            )}
          </section>
          {selected && (
            <IntakeForm
              language={language}
              location={location}
              visit={selected}
              intake={intake}
            />
          )}
          {selected && (
            <Documents
              attachments={attachments}
              visit={selected}
              doctor={false}
            />
          )}
          <section className={panel}>
            <h2 className="text-lg font-semibold">{copy.released}</h2>
            {!releasedResponse?.data?.length ? (
              <p className="text-sm">
                Your clinician-released records will appear here.
              </p>
            ) : (
              (releasedResponse.data as RecordRow[]).map((record) => (
                <details
                  key={record.id}
                  className="rounded border border-border p-3"
                >
                  <summary className="cursor-pointer font-medium">
                    Version {record.version} ·{" "}
                    {date.format(new Date(record.released_at!))}
                  </summary>
                  <RecordView record={record} />
                  <Link
                    className="text-sm text-primary underline"
                    href={`/patient/records/${record.id}`}
                  >
                    Print released record
                  </Link>
                </details>
              ))
            )}
          </section>
        </div>
      )}

      {route === "doctor" && (
        <AvailabilityForm
          route={route}
          location={location}
          doctors={[]}
          user={user.id}
        />
      )}
      {route === "doctor" && selected && (
        <section aria-label="Clinical encounter" className="space-y-4">
          <nav
            aria-label="Encounter sections"
            className="flex flex-wrap gap-3 text-sm"
          >
            <a className="text-primary underline" href="#encounter-context">
              Patient context
            </a>
            {["in_consultation", "completed"].includes(selected.status) && (
              <>
                <a
                  className="text-primary underline"
                  href="#encounter-documentation"
                >
                  Documentation
                </a>
                <a className="text-primary underline" href="#encounter-review">
                  Clinical review
                </a>
              </>
            )}
          </nav>
          <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,3fr)]">
            <aside
              id="encounter-context"
              aria-label="Patient context"
              className="min-w-0 space-y-4"
            >
              <section className={panel}>
                <h2 className="text-lg font-semibold">
                  {selected.patient_name}
                </h2>
                <p className="text-sm text-muted-foreground">
                  Patient #{selected.patient_number} · {words(selected.status)}
                </p>
                {demographics && (
                  <p className="break-all text-sm">
                    {demographics.email} · {demographics.phone}
                  </p>
                )}
                {intake ? (
                  <dl className="space-y-2 text-sm">
                    {Object.entries(intake).map(([item, value]) => (
                      <div key={item}>
                        <dt className="font-semibold capitalize">{item}</dt>
                        <dd className="whitespace-pre-wrap break-words">
                          {value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p className="text-sm">No intake has been confirmed.</p>
                )}
                {registry && (
                  <PatientRegistry
                    rows={(registry.data ?? []) as RegistryEntry[]}
                    visit={selected.id}
                    branch={location.branch_id}
                    date={date}
                    editable={
                      selected.status === "in_consultation" &&
                      !history.some((record) =>
                        ["in_review", "approved", "released"].includes(
                          record.status ?? "",
                        ),
                      )
                    }
                  />
                )}
                <VisitHistoryPanel
                  rows={(visitHistory?.data ?? []) as VisitHistoryEntry[]}
                  visit={selected.id}
                  branch={location.branch_id}
                  user={user.id}
                  date={date}
                  editable={
                    ["in_consultation", "completed"].includes(
                      selected.status,
                    ) &&
                    !history.some((record) =>
                      ["in_review", "approved", "released"].includes(
                        record.status ?? "",
                      ),
                    )
                  }
                />
                {templateResult?.data?.length ? (
                  <section className="space-y-2 border-t border-border pt-3">
                    <h3 className="text-sm font-semibold">Clinic templates</h3>
                    {templateResult.data.map((template) => (
                      <details key={template.id}>
                        <summary className="cursor-pointer text-sm">
                          {template.name}
                        </summary>
                        <p className="mt-2 whitespace-pre-wrap break-words text-sm">
                          {template.guidance}
                        </p>
                      </details>
                    ))}
                  </section>
                ) : null}
                <div className="space-y-2 border-t border-border pt-3">
                  <h3 className="text-sm font-semibold">
                    Prior encounters you can access
                  </h3>
                  {previousResponse?.data?.length ? (
                    <ul className="space-y-1 text-sm">
                      {previousResponse.data.map((visit) => (
                        <li key={visit.id}>
                          <Link
                            className="text-primary underline"
                            href={routeUrl(visit.id)}
                          >
                            {date.format(new Date(visit.starts_at))} ·{" "}
                            {words(visit.status)}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      No earlier visits are available.
                    </p>
                  )}
                </div>
                {timelineResponse?.data?.length ? (
                  <div className="space-y-2 border-t border-border pt-3">
                    <h3 className="text-sm font-semibold">
                      Consultation timeline
                    </h3>
                    <ol className="space-y-2 text-sm">
                      {timelineResponse.data.map(
                        (event: {
                          id: string;
                          event: string;
                          created_at: string;
                        }) => (
                          <li key={event.id}>
                            <time
                              dateTime={event.created_at}
                              className="text-muted-foreground"
                            >
                              {date.format(new Date(event.created_at))}
                            </time>{" "}
                            · {event.event}
                          </li>
                        ),
                      )}
                    </ol>
                  </div>
                ) : null}
                {["waiting", "called"].includes(selected.status) && (
                  <VisitAction
                    route={route}
                    location={location}
                    visit={selected.id}
                    next="in_consultation"
                  />
                )}
                {selected.status === "in_consultation" && (
                  <VisitAction
                    route={route}
                    location={location}
                    visit={selected.id}
                    next="completed"
                  />
                )}
              </section>
              {["in_consultation", "completed"].includes(selected.status) && (
                <section className={panel}>
                  <h2 className="font-semibold">Visit vitals</h2>
                  <p className="text-sm text-muted-foreground">
                    Enter measured observations. Blood pressure requires both
                    values.
                  </p>
                  {!history.some((item) =>
                    ["approved", "released"].includes(item.status ?? ""),
                  ) && (
                    <Form
                      route={route}
                      action="vitals"
                      location={location}
                      visit={selected.id}
                      label="Save vitals"
                    >
                      <VitalInputs />
                    </Form>
                  )}
                  {currentVitals.map((row) => (
                    <div
                      key={row.id}
                      className="space-y-2 border-t border-border pt-2 text-sm"
                    >
                      <p className="font-semibold">
                        {date.format(new Date(row.recorded_at))} ·{" "}
                        {vitalSources[row.measurement_source]}
                        {supersededVitals.has(row.id) && " · Superseded"}
                      </p>
                      <VitalMeasurements row={row} />
                      {!supersededVitals.has(row.id) &&
                        !history.some((item) =>
                          ["approved", "released"].includes(item.status ?? ""),
                        ) && (
                          <details>
                            <summary className="cursor-pointer font-semibold">
                              Correct these measurements
                            </summary>
                            <Form
                              route={route}
                              action="vitals"
                              location={location}
                              visit={selected.id}
                              label="Save corrected vitals"
                            >
                              <VitalInputs row={row} />
                            </Form>
                          </details>
                        )}
                    </div>
                  ))}
                  <details
                    open={
                      Boolean(query.vitalsFrom || query.vitalsTo) || undefined
                    }
                    className="space-y-2 border-t border-border pt-3"
                  >
                    <summary className="cursor-pointer font-semibold">
                      Vitals trends
                    </summary>
                    <p className="text-sm text-muted-foreground">
                      The latest measurements from this visit and up to five
                      earlier assigned visits. Trends use recorded values with
                      the same units.
                    </p>
                    <form
                      action="/doctor"
                      className="flex flex-wrap items-end gap-2"
                    >
                      <input type="hidden" name="visit" value={selected.id} />
                      <input
                        type="hidden"
                        name="branch"
                        value={location.branch_id}
                      />
                      <label className="text-sm">
                        Vitals from (UTC)
                        <input
                          type="date"
                          name="vitalsFrom"
                          className="field"
                          defaultValue={vitalsFrom}
                        />
                      </label>
                      <label className="text-sm">
                        Vitals to (UTC)
                        <input
                          type="date"
                          name="vitalsTo"
                          className="field"
                          defaultValue={vitalsTo}
                        />
                      </label>
                      <Button>Filter vitals</Button>
                      {(query.vitalsFrom || query.vitalsTo) && (
                        <Link
                          className="text-sm text-primary underline"
                          href={`/doctor?branch=${location.branch_id}&visit=${selected.id}`}
                        >
                          Clear vitals dates
                        </Link>
                      )}
                    </form>
                    {invalidVitalsRange ? (
                      <p role="alert" className="text-sm">
                        Enter valid dates with the start on or before the end.
                      </p>
                    ) : (vitalsFrom || vitalsTo) && trendRows.length === 0 ? (
                      <p className="text-sm">
                        No measurements in this date range.
                      </p>
                    ) : trends.length ? (
                      <div className="grid gap-3 xl:grid-cols-2">
                        {trends.map(({ key, label, readings }) => (
                          <VitalTrend
                            key={key}
                            label={label}
                            readings={readings}
                            date={date}
                          />
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm">
                        At least two visits with the same measurement are needed
                        to show a trend.
                      </p>
                    )}
                  </details>
                  {Array.from(latestPriorVitals.values()).some(
                    insideVitalsRange,
                  ) && (
                    <section className="space-y-2 border-t border-border pt-3">
                      <h3 className="font-semibold">
                        Latest measurements from earlier assigned visits
                      </h3>
                      {Array.from(latestPriorVitals.values())
                        .filter(insideVitalsRange)
                        .map((row) => (
                          <details
                            key={row.id}
                            className="rounded border border-border p-2"
                          >
                            <summary className="cursor-pointer text-sm">
                              {date.format(new Date(row.recorded_at))} ·{" "}
                              {vitalSources[row.measurement_source]}
                            </summary>
                            <VitalMeasurements row={row} />
                          </details>
                        ))}
                    </section>
                  )}
                </section>
              )}
              {["in_consultation", "completed"].includes(selected.status) && (
                <section className={panel}>
                  <h2 className="font-semibold">Consultation language</h2>
                  <p className="text-sm">
                    Recorded language: {consultationLanguages[spokenLanguage]}
                  </p>
                  {!history.some((item) =>
                    ["approved", "released"].includes(item.status ?? ""),
                  ) && (
                    <Form
                      route="doctor"
                      action="consultation-language"
                      location={location}
                      visit={selected.id}
                      label="Save consultation language"
                    >
                      <label className="text-sm">
                        Spoken language
                        <select
                          name="language"
                          defaultValue={spokenLanguage}
                          className="field"
                        >
                          {Object.entries(consultationLanguages).map(
                            ([code, label]) => (
                              <option key={code} value={code}>
                                {label}
                              </option>
                            ),
                          )}
                        </select>
                      </label>
                    </Form>
                  )}
                </section>
              )}
            </aside>
            <div className="min-w-0 space-y-4">
              <Documents attachments={attachments} visit={selected} doctor />
              {["in_consultation", "completed"].includes(selected.status) && (
                <>
                  <section className={panel} id="transcript-segments">
                    <h2 className="font-semibold">
                      Manual transcript segments
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      Original text is retained. Enter timestamps and speakers
                      manually. Segments display in entry order.
                    </p>
                    <TranscriptSegmentSearch
                      segments={transcriptSegments.map((segment) => {
                        const text =
                          segment.corrected_text ?? segment.original_text;
                        return {
                          position: segment.position,
                          text: [
                            segment.original_text,
                            segment.corrected_text,
                          ].join("\n"),
                          content: (
                            <details
                              className="rounded border border-border p-3"
                              key={segment.position}
                            >
                              <summary className="cursor-pointer font-medium capitalize">
                                Segment {segment.position} · {segment.speaker} ·{" "}
                                {segment.elapsed_seconds === null
                                  ? "Timestamp unavailable"
                                  : `${segment.elapsed_seconds}s`}
                              </summary>
                              <p className="mt-2 text-sm font-medium">
                                Original segment
                              </p>
                              <p
                                dir="auto"
                                className="whitespace-pre-wrap break-words text-sm"
                              >
                                {segment.original_text}
                              </p>
                              {segment.corrected_text && (
                                <>
                                  <p className="mt-2 text-sm font-medium">
                                    Corrected segment
                                  </p>
                                  <p
                                    dir="auto"
                                    className="whitespace-pre-wrap break-words text-sm"
                                  >
                                    {segment.corrected_text}
                                  </p>
                                </>
                              )}
                              <p className="my-2 text-sm text-muted-foreground">
                                {text.trim().split(/\s+/u).length} words ·{" "}
                                {Array.from(text).length} characters
                              </p>
                              <Link
                                className="text-sm underline"
                                href={`/doctor?branch=${location.branch_id}&visit=${selected.id}&transcriptHistory=${segment.position}#transcript-version-history`}
                              >
                                View segment {segment.position} history
                              </Link>
                              {transcriptEditable && (
                                <TranscriptSegmentForm
                                  key={segment.revision}
                                  location={location}
                                  visit={selected.id}
                                  position={segment.position}
                                  segment={segment}
                                />
                              )}
                            </details>
                          ),
                        };
                      })}
                    />
                    {transcriptVersions.length > 0 && (
                      <section id="transcript-version-history">
                        <h3 className="font-semibold">
                          Segment {transcriptPosition} version history
                        </h3>
                        <p className="text-sm text-muted-foreground">
                          Showing the latest 20 revisions.
                        </p>
                        <ol className="space-y-2">
                          {transcriptVersions.map((revision) => (
                            <li className="text-sm" key={revision.revision}>
                              <p>
                                Version {revision.revision} ·{" "}
                                {date.format(new Date(revision.recorded_at))} ·{" "}
                                {revision.speaker} ·{" "}
                                {revision.elapsed_seconds === null
                                  ? "Timestamp unavailable"
                                  : `${revision.elapsed_seconds}s`}
                              </p>
                              <p
                                dir="auto"
                                className="whitespace-pre-wrap break-words"
                              >
                                {revision.corrected_text ??
                                  revision.original_text}
                              </p>
                            </li>
                          ))}
                        </ol>
                      </section>
                    )}
                    {transcriptEditable && nextTranscriptPosition <= 100 && (
                      <TranscriptSegmentForm
                        key={nextTranscriptPosition}
                        location={location}
                        visit={selected.id}
                        position={nextTranscriptPosition}
                      />
                    )}
                  </section>
                  <DoctorRecord
                    location={location}
                    visit={selected}
                    record={history[0]}
                    history={history}
                    intake={intake}
                    evidence={
                      (evidenceResponse?.data ?? []) as EvidenceReview[]
                    }
                    claims={(claimResponse?.data ?? []) as Claim[]}
                    diagnoses={(diagnosisResponse?.data ?? []) as Diagnosis[]}
                    safetyReviews={
                      (safetyReviewResponse?.data ?? []) as SafetyReview[]
                    }
                    documents={attachments}
                    segments={transcriptSegments}
                    prescriptionLimit={prescriptionLimit}
                    cosignCandidates={
                      (candidateResponse?.data ?? []) as CosignCandidate[]
                    }
                    cosignHistory={
                      (cosignResponse?.data ?? []) as CosignHistory[]
                    }
                    assignment={
                      assignmentResponse?.data as AssignmentDetails | undefined
                    }
                  />
                </>
              )}
            </div>
          </div>
        </section>
      )}
      {route !== "patient" && (
        <section className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Current queue</h2>
            <QueueRefresh automatic={!selected} />
          </div>
          {route === "reception" && (
            <form className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="branch" value={location.branch_id} />
              <label className="text-sm font-medium">
                Filter by doctor
                <select
                  name="clinician"
                  defaultValue={clinician ?? ""}
                  className={textBox}
                >
                  <option value="">All doctors</option>
                  {doctors.map((doctor) => (
                    <option key={doctor.id} value={doctor.id}>
                      {doctor.name}
                    </option>
                  ))}
                </select>
              </label>
              <Button variant="outline">Apply filter</Button>
            </form>
          )}
          {!queue.length && (
            <p className="text-sm">
              No patients are waiting or in consultation.
            </p>
          )}
          <ul className="divide-y divide-border">
            {queue.map((visit) => (
              <li
                key={visit.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <p>
                  #{visit.queue_token} · {visit.patient_name} ·{" "}
                  {words(visit.status)}
                </p>
                {route === "doctor" ? (
                  <Link
                    className="text-primary underline"
                    href={routeUrl(visit.id)}
                  >
                    Open encounter
                  </Link>
                ) : (
                  visit.status === "waiting" && (
                    <VisitAction
                      route={route}
                      location={location}
                      visit={visit.id}
                      next="called"
                    />
                  )
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className={panel}>
        <h2 className="text-lg font-semibold">
          {route === "patient" ? copy.appointments : "Appointments"}
        </h2>
        {!visits.length && (
          <p className="text-sm">
            {route === "patient"
              ? copy.noAppointments
              : "No appointments for this branch."}
          </p>
        )}
        <ul className="divide-y divide-border">
          {visits.map((visit) => (
            <li
              key={visit.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div>
                <p className="font-medium">
                  {route === "patient"
                    ? date.format(new Date(visit.starts_at))
                    : visit.patient_name}
                </p>
                <p className="text-sm capitalize text-muted-foreground">
                  {route !== "patient" &&
                    `${date.format(new Date(visit.starts_at))} · `}
                  {words(visit.status)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {route !== "reception" && (
                  <Link
                    href={routeUrl(visit.id)}
                    className="text-sm text-primary underline"
                  >
                    {route === "doctor" ? "Open encounter" : copy.openIntake}
                  </Link>
                )}
                {visit.status === "booked" && route !== "doctor" && (
                  <VisitAction
                    route={route}
                    location={location}
                    visit={visit.id}
                    next="cancelled"
                  />
                )}
                {route === "reception" && visit.status === "booked" && (
                  <>
                    <VisitAction
                      route={route}
                      location={location}
                      visit={visit.id}
                      next="waiting"
                    />
                    <VisitAction
                      route={route}
                      location={location}
                      visit={visit.id}
                      next="no_show"
                    />
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
        <nav
          className="flex gap-4 text-sm text-primary"
          aria-label="Appointment pages"
        >
          {appointmentPage > 1 && (
            <Link href={appointmentHref(appointmentPage - 1)}>
              Previous appointments
            </Link>
          )}
          {(visitsResponse.count ?? 0) > appointmentOffset + 20 && (
            <Link href={appointmentHref(appointmentPage + 1)}>
              Next appointments
            </Link>
          )}
        </nav>
      </section>
    </div>
  );
}
