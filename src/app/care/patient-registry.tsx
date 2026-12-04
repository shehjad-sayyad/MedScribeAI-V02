import { saveCare } from "./actions";

const states = {
  medication: {
    current: "Current",
    previous: "Previous",
    uncertain: "Uncertain",
  },
  allergy: {
    reported: "Reported",
    confirmed: "Confirmed",
    ruled_out: "Ruled out",
    uncertain: "Uncertain",
  },
};

const sources = {
  patient_report: "Patient report",
  existing_record: "Existing record",
  clinician: "Clinician documented",
};

type Kind = keyof typeof states;

export type RegistryEntry = {
  id: string;
  kind: Kind;
  substance: string;
  state: string;
  details: string;
  severity: string | null;
  source: keyof typeof sources;
  recorded_at: string;
  superseded: boolean;
};

function RegistryForm({
  visit,
  branch,
  kind,
  entry,
}: {
  visit: string;
  branch: string;
  kind: Kind;
  entry?: RegistryEntry;
}) {
  return (
    <form
      action={saveCare}
      className="space-y-3 rounded-lg border border-border p-3"
    >
      <input type="hidden" name="route" value="doctor" />
      <input type="hidden" name="action" value="patient-registry" />
      <input type="hidden" name="visit" value={visit} />
      <input type="hidden" name="location" value={branch} />
      <input type="hidden" name="kind" value={kind} />
      {entry && <input type="hidden" name="previous" value={entry.id} />}
      <label className="block text-sm">
        {kind === "allergy" ? "Allergen or drug" : "Medication name"}
        <input
          name="substance"
          className="field"
          required
          maxLength={200}
          defaultValue={entry?.substance}
        />
      </label>
      <label className="block text-sm">
        Registry status
        <select name="state" className="field" defaultValue={entry?.state}>
          {Object.entries(states[kind]).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        Registry source
        <select name="source" className="field" defaultValue={entry?.source}>
          {Object.entries(sources).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {kind === "allergy" && (
        <label className="block text-sm">
          Documented severity
          <select
            name="severity"
            className="field"
            defaultValue={entry?.severity ?? ""}
          >
            <option value="">Not documented</option>
            <option value="unknown">Unknown</option>
            <option value="mild">Mild</option>
            <option value="moderate">Moderate</option>
            <option value="severe">Severe</option>
          </select>
        </label>
      )}
      <label className="block text-sm">
        {kind === "allergy" ? "Documented reaction" : "Reconciliation notes"}
        <textarea
          name="details"
          className="field"
          rows={3}
          maxLength={1000}
          defaultValue={entry?.details}
        />
      </label>
      <button className="button">
        {entry
          ? "Save reconciliation"
          : kind === "allergy"
            ? "Add allergy entry"
            : "Add medication entry"}
      </button>
    </form>
  );
}

export function PatientRegistry({
  rows,
  visit,
  branch,
  editable,
  date,
}: {
  rows: RegistryEntry[];
  visit: string;
  branch: string;
  editable: boolean;
  date: Intl.DateTimeFormat;
}) {
  return (
    <section className="space-y-3 border-t border-border pt-4">
      <h3 className="font-semibold">Patient medications and allergies</h3>
      <p className="text-sm text-muted-foreground">
        Recorded entries for this patient and branch. An empty list means no
        entries are documented here.
      </p>
      {(["medication", "allergy"] as const).map((kind) => (
        <section key={kind} className="space-y-2">
          <h4 className="text-sm font-semibold">
            {kind === "allergy" ? "Drug allergies" : "Medication history"}
          </h4>
          {editable && (
            <details>
              <summary className="cursor-pointer text-sm">
                {kind === "allergy" ? "Record allergy" : "Record medication"}
              </summary>
              <RegistryForm visit={visit} branch={branch} kind={kind} />
            </details>
          )}
          {rows
            .filter((entry) => entry.kind === kind)
            .map((entry) => (
              <details
                key={entry.id}
                className="rounded-lg border border-border p-3 text-sm"
              >
                <summary className="cursor-pointer font-semibold break-words">
                  {entry.substance} · {entry.state.replaceAll("_", " ")}
                  {entry.superseded && " · Superseded"}
                </summary>
                <p className="mt-2 text-muted-foreground">
                  {sources[entry.source]} ·{" "}
                  <time dateTime={entry.recorded_at}>
                    {date.format(new Date(entry.recorded_at))}
                  </time>
                </p>
                {entry.severity && <p>Recorded severity: {entry.severity}</p>}
                {entry.details && (
                  <p className="my-2 whitespace-pre-wrap break-words">
                    {entry.details}
                  </p>
                )}
                {editable && !entry.superseded && (
                  <details>
                    <summary className="cursor-pointer">
                      Reconcile entry
                    </summary>
                    <RegistryForm
                      visit={visit}
                      branch={branch}
                      kind={kind}
                      entry={entry}
                    />
                  </details>
                )}
              </details>
            ))}
        </section>
      ))}
    </section>
  );
}
