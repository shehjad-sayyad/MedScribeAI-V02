import { saveCare } from "./actions";

const categories = {
  chief_complaint: "Chief complaint",
  symptom: "Symptom",
  symptom_duration: "Symptom duration",
  negative_finding: "Relevant negative finding",
  chronic_condition: "Chronic condition",
  previous_illness: "Previous illness",
  surgical_history: "Surgical history",
  family_history: "Family history",
  social_history: "Social history",
  observation: "Clinical observation",
};

const states = {
  documented: "Documented",
  unknown: "Unknown",
  uncertain: "Uncertain",
  not_documented: "Not documented",
};

const sources = {
  clinician: "Clinician observation",
  patient_report: "Patient report",
  existing_record: "Existing record",
};

export type VisitHistoryEntry = {
  id: string;
  category: keyof typeof categories;
  status: keyof typeof states;
  source: keyof typeof sources;
  details: string;
  recorded_by: string;
  recorded_at: string;
  replaces: string | null;
};

function HistoryForm({
  visit,
  branch,
  correction,
}: {
  visit: string;
  branch: string;
  correction?: VisitHistoryEntry;
}) {
  return (
    <form
      action={saveCare}
      className="space-y-3 rounded-lg border border-border p-3"
    >
      <input type="hidden" name="action" value="visit-history" />
      <input type="hidden" name="route" value="doctor" />
      <input type="hidden" name="visit" value={visit} />
      <input type="hidden" name="location" value={branch} />
      {correction ? (
        <>
          <input type="hidden" name="previous" value={correction.id} />
          <input type="hidden" name="category" value={correction.category} />
        </>
      ) : (
        <label className="block text-sm">
          History category
          <select name="category" className="field">
            {Object.entries(categories).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">
          Documentation status
          <select
            name="entry_status"
            className="field"
            defaultValue={correction?.status ?? "documented"}
          >
            {Object.entries(states).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          History source
          <select
            name="source"
            className="field"
            defaultValue={correction?.source ?? "clinician"}
          >
            {Object.entries(sources).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="block text-sm">
        History details
        <textarea
          className="field"
          name="details"
          rows={3}
          maxLength={2000}
          defaultValue={correction?.details}
        />
      </label>
      <button className="button">
        {correction ? "Save history correction" : "Add history entry"}
      </button>
    </form>
  );
}

export function VisitHistoryPanel({
  rows,
  visit,
  branch,
  user,
  editable,
  date,
}: {
  rows: VisitHistoryEntry[];
  visit: string;
  branch: string;
  user: string;
  editable: boolean;
  date: Intl.DateTimeFormat;
}) {
  const replaced = new Set(rows.flatMap((item) => item.replaces ?? []));
  return (
    <section className="space-y-3 border-t border-border pt-4">
      <h3 className="font-semibold">Structured medical history</h3>
      <p className="text-sm text-muted-foreground">
        Record what is known and its source. Corrections keep the earlier entry.
      </p>
      {!rows.length && (
        <p className="text-sm">No structured history entries for this visit.</p>
      )}
      {editable && (
        <details>
          <summary className="cursor-pointer text-sm font-semibold">
            Record patient history
          </summary>
          <HistoryForm visit={visit} branch={branch} />
        </details>
      )}
      {rows.map((item) => (
        <details
          key={item.id}
          className="rounded-lg border border-border p-3 text-sm"
        >
          <summary className="cursor-pointer font-semibold">
            {categories[item.category]} · {states[item.status]}
            {replaced.has(item.id) && " · Superseded"}
          </summary>
          <p className="mt-2 text-muted-foreground">
            {sources[item.source]} ·{" "}
            {item.recorded_by === user
              ? "Recorded by you"
              : "Recorded by clinician"}{" "}
            ·{" "}
            <time dateTime={item.recorded_at}>
              {date.format(new Date(item.recorded_at))}
            </time>
          </p>
          {item.details && (
            <p className="my-2 whitespace-pre-wrap break-words">
              {item.details}
            </p>
          )}
          {editable && !replaced.has(item.id) && (
            <details>
              <summary className="cursor-pointer font-semibold">
                Correct entry
              </summary>
              <HistoryForm visit={visit} branch={branch} correction={item} />
            </details>
          )}
        </details>
      ))}
    </section>
  );
}
