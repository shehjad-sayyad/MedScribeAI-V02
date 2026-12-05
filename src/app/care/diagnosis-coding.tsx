import { saveDiagnosis } from "./diagnosis-actions";
import type { Claim } from "./claims";

export type Diagnosis = {
  id: string;
  record_revision: number;
  code: string;
  description: string;
  system: string;
  terminology_version: string;
  claim_id: string;
  replaces: string | null;
  confirmed_at: string;
};

export function DiagnosisCoding({
  diagnoses,
  claims,
  record,
  visit,
  branch,
  revision,
  draft,
}: {
  diagnoses: Diagnosis[];
  claims: Claim[];
  record: string;
  visit: string;
  branch: string;
  revision: number;
  draft: boolean;
}) {
  const superseded = new Set(diagnoses.map(({ replaces }) => replaces));
  return (
    <section
      id="clinical-coding"
      className="space-y-3 rounded-lg border border-border p-3"
    >
      <h3 className="font-semibold">Manual ICD-10 coding</h3>
      <p className="text-sm text-muted-foreground">
        Use your authorized coding reference. The application checks format and
        records clinician confirmation.
      </p>
      {!diagnoses.length && (
        <p className="text-sm">No diagnosis codes confirmed.</p>
      )}
      {diagnoses.map((row) => (
        <article
          key={row.id}
          className="space-y-1 border-b border-border pb-2 text-sm"
        >
          <p className="font-semibold break-words">
            {row.code} · {row.description}
          </p>
          <p>
            {row.system} · Edition {row.terminology_version} · Draft revision{" "}
            {row.record_revision}
          </p>
          <p>
            {row.confirmed_at.slice(0, 10)}
            {superseded.has(row.id) ? " · Superseded" : ""}
          </p>
          <p className="break-words">
            Claim: {claims.find(({ id }) => id === row.claim_id)?.claim_text}
          </p>
        </article>
      ))}
      {draft && !claims.length && (
        <p className="text-sm">
          Register a clinical claim before adding a code.
        </p>
      )}
      {draft && claims.length > 0 && (
        <form action={saveDiagnosis} className="space-y-3">
          <input type="hidden" name="record" value={record} />
          <input type="hidden" name="visit" value={visit} />
          <input type="hidden" name="branch" value={branch} />
          <input type="hidden" name="revision" value={revision} />
          <label className="block text-sm">
            Diagnosis code
            <input className="field" name="code" maxLength={8} required />
          </label>
          <label className="block text-sm">
            Code description
            <input
              className="field"
              name="description"
              maxLength={300}
              required
            />
          </label>
          <label className="block text-sm">
            Coding system
            <select name="system" className="field">
              <option>ICD-10</option>
              <option>ICD-10-CM</option>
            </select>
          </label>
          <label className="block text-sm">
            Terminology edition
            <input className="field" name="edition" maxLength={50} required />
          </label>
          <label className="block text-sm">
            Supporting claim
            <select name="claim" className="field" required defaultValue="">
              <option value="" disabled>
                Select a claim
              </option>
              {claims.map(({ id, claim_text }) => (
                <option key={id} value={id}>
                  {claim_text}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            Correct an existing code
            <select name="previous" className="field">
              <option value="">New code</option>
              {diagnoses
                .filter(({ id }) => !superseded.has(id))
                .map(({ id, code }) => (
                  <option key={id} value={id}>
                    {code}
                  </option>
                ))}
            </select>
          </label>
          <label className="flex gap-2 text-sm">
            <input name="confirmed" type="checkbox" required /> I verified this
            code, edition and supporting claim.
          </label>
          <button className="button">Confirm diagnosis code</button>
        </form>
      )}
    </section>
  );
}
