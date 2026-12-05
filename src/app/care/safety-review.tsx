import { saveSafetyReview } from "./safety-actions";
import { safetyCategories } from "./safety-categories";
import type { Claim } from "./claims";

export type SafetyReview = {
  id: string;
  record_revision: number;
  category: keyof typeof safetyCategories;
  status: string;
  source: string;
  explanation: string;
  claim_id: string | null;
  resolution: string | null;
  reviewed_at: string;
};

export function ClinicalSafety({
  reviews,
  claims,
  record,
  visit,
  branch,
  revision,
  draft,
}: {
  reviews: SafetyReview[];
  claims: Claim[];
  record: string;
  visit: string;
  branch: string;
  revision: number;
  draft: boolean;
}) {
  return (
    <section
      id="clinical-safety"
      className="space-y-3 rounded-lg border border-border p-3"
    >
      <h3 className="font-semibold">Clinical safety review</h3>
      <p className="text-sm text-muted-foreground">
        Allergy, drug interaction and drug-condition checks require manual
        review. Automated medical-reference checks are unavailable.
      </p>
      <ul className="space-y-1 text-sm">
        {claims.map(({ id, claim_text, care_claim_reviews }) => {
          const latest = care_claim_reviews
            .filter((item) => item.revision === revision)
            .sort((first, second) => second.id - first.id)[0];
          const finding = !latest?.source_kind
            ? "No current source recorded"
            : latest.decision === "unsupported" ||
                latest.decision === "contradictory"
              ? latest.decision
              : null;
          return (
            finding && (
              <li key={id} className="break-words">
                {finding} · {claim_text}
              </li>
            )
          );
        })}
      </ul>
      {reviews.map((item) => (
        <article
          key={item.id}
          className="space-y-1 border-b border-border pb-2 text-sm"
        >
          <p className="font-semibold">
            {safetyCategories[item.category]} ·{" "}
            {item.status.replaceAll("_", " ")}
          </p>
          <p className="break-words">Source: {item.source}</p>
          <p className="break-words">{item.explanation}</p>
          {item.claim_id && (
            <p className="break-words">
              Claim: {claims.find(({ id }) => id === item.claim_id)?.claim_text}
            </p>
          )}
          {item.resolution && (
            <p className="break-words">Resolution: {item.resolution}</p>
          )}
          <p>
            {item.reviewed_at.slice(0, 10)} · Draft revision{" "}
            {item.record_revision}
          </p>
        </article>
      ))}
      {draft && (
        <details>
          <summary className="cursor-pointer text-sm font-medium">
            Record safety review
          </summary>
          <form action={saveSafetyReview} className="mt-2 space-y-3">
            <input type="hidden" name="record" value={record} />
            <input type="hidden" name="visit" value={visit} />
            <input type="hidden" name="branch" value={branch} />
            <input type="hidden" name="revision" value={revision} />
            <label className="block text-sm">
              Safety category
              <select name="category" className="field">
                {Object.entries(safetyCategories).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              Safety review status
              <select name="status" className="field">
                <option value="needs_followup">Needs follow-up</option>
                <option value="resolved">Resolved</option>
                <option value="not_applicable">Not applicable</option>
              </select>
            </label>
            <label className="block text-sm">
              Safety evidence source
              <input name="source" className="field" required maxLength={200} />
            </label>
            <label className="block text-sm">
              Safety explanation
              <textarea
                name="explanation"
                className="field"
                required
                maxLength={1200}
              />
            </label>
            <label className="block text-sm">
              Related clinical claim
              <select name="claim" className="field">
                <option value="">No linked claim</option>
                {claims.map(({ id, claim_text }) => (
                  <option key={id} value={id}>
                    {claim_text}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              Resolution notes (required when resolved)
              <textarea name="resolution" className="field" maxLength={1200} />
            </label>
            <label className="flex gap-2 text-sm">
              <input type="checkbox" name="acknowledged" required /> I reviewed
              this item.
            </label>
            <button className="button">Save safety review</button>
          </form>
        </details>
      )}
    </section>
  );
}
