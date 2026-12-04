import { CitedAudio } from "./cited-audio";
import { saveClaim } from "./claim-actions";

type Review = {
  id: number;
  revision: number;
  decision: string;
  source_kind: string | null;
  source_locator: string | null;
  source_excerpt: string | null;
  correction: string | null;
  document_page: number | null;
  span_start: number | null;
  note: string;
  reviewed_at: string;
};

export type Claim = {
  id: string;
  section: string;
  claim_text: string;
  care_claim_reviews: Review[];
};

export function ClinicalClaims({
  branch,
  visit,
  record,
  revision,
  draft,
  claims,
  documents,
  segments,
}: {
  branch: string;
  visit: string;
  record: string;
  revision: number;
  draft: boolean;
  claims: Claim[];
  documents: { path: string; category: string }[];
  segments: { position: number; revision: number; speaker: string }[];
}) {
  const context = (
    <>
      <input type="hidden" name="branch" value={branch} />
      <input type="hidden" name="visit" value={visit} />
      <input type="hidden" name="record" value={record} />
      <input type="hidden" name="revision" value={revision} />
    </>
  );
  return (
    <section
      id="clinical-claims"
      className="space-y-4 rounded-lg border border-border bg-background p-4"
    >
      <h3 className="font-semibold">Clinical claims</h3>
      <p className="text-sm text-muted-foreground">
        Register exact excerpts from the saved SOAP note. Resolve each
        registered claim against the current draft before submitting it for
        review.
      </p>
      {draft && (
        <form action={saveClaim} className="grid gap-3">
          {context}
          <label className="text-sm">
            Claim SOAP section
            <select name="section" className="field">
              {["subjective", "objective", "assessment", "plan"].map(
                (section) => (
                  <option key={section}>{section}</option>
                ),
              )}
            </select>
          </label>
          <label className="text-sm">
            Exact claim text
            <textarea
              name="excerpt"
              className="field"
              required
              maxLength={1000}
            />
          </label>
          <div>
            <button className="button">Register claim</button>
          </div>
        </form>
      )}
      {claims.map((claim) => {
        const reviews = claim.care_claim_reviews.toSorted(
          (a, b) => b.id - a.id,
        );
        const latest = reviews[0];
        return (
          <details
            key={claim.id}
            className="space-y-3 rounded-lg border border-border bg-white p-3"
          >
            <summary className="cursor-pointer break-words text-sm font-semibold">
              {claim.section} · {latest ? latest.decision : "unreviewed"}
              {draft && latest && latest.revision !== revision
                ? " (previous draft)"
                : ""}{" "}
              · {claim.claim_text}
            </summary>
            {draft && (
              <form action={saveClaim} className="grid gap-3 sm:grid-cols-2">
                {context}
                <input type="hidden" name="claim" value={claim.id} />
                <label className="text-sm">
                  Claim decision
                  <select name="decision" className="field">
                    {[
                      "supported",
                      "unsupported",
                      "contradictory",
                      "uncertain",
                      "corrected",
                    ].map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                </label>
                <label className="text-sm">
                  Source type
                  <select name="kind" className="field">
                    <option value="">No citation</option>
                    <option value="intake">Intake field</option>
                    <option value="transcript">Transcript span</option>
                    <option value="document">Private document</option>
                    <option value="segment">Transcript segment revision</option>
                    <option value="audio">Recording timestamp</option>
                  </select>
                </label>
                <label className="text-sm sm:col-span-2">
                  Intake field key or private document path
                  <input
                    name="locator"
                    className="field"
                    maxLength={500}
                    aria-describedby={`citation-${claim.id}`}
                    list={`sources-${claim.id}`}
                  />
                </label>
                <datalist id={`sources-${claim.id}`}>
                  {[
                    "complaint",
                    "symptoms",
                    "history",
                    "allergies",
                    "medications",
                    "duration",
                  ].map((key) => (
                    <option key={key} value={key} />
                  ))}
                  {documents.map((document) => (
                    <option key={document.path} value={document.path}>
                      {document.category}
                    </option>
                  ))}
                </datalist>
                <p
                  id={`citation-${claim.id}`}
                  className="text-xs text-muted-foreground sm:col-span-2"
                >
                  Intake keys include complaint, symptoms, history, allergies,
                  medications and duration. Use a visit document path for
                  document citations.
                </p>
                <label className="text-sm">
                  Transcript segment revision
                  <select name="segment" className="field">
                    <option value="">Select a segment</option>
                    {segments.map(({ position, revision, speaker }) => (
                      <option key={position} value={`${position}:${revision}`}>
                        Segment {position} · revision {revision} · {speaker}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm">
                  Private recording
                  <select name="recording" className="field">
                    <option value="">Select a recording</option>
                    {documents
                      .filter(({ category }) => category === "recording")
                      .map(({ path }, index) => (
                        <option key={path} value={path}>
                          Recording {index + 1}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="text-sm">
                  Recording offset (seconds)
                  <input
                    type="number"
                    min="0"
                    max="86400"
                    name="seconds"
                    className="field"
                  />
                </label>
                <label className="text-sm">
                  Transcript start (first character = 1)
                  <input type="number" min="1" name="start" className="field" />
                </label>
                <label className="text-sm">
                  Transcript length
                  <input
                    type="number"
                    min="1"
                    max="1000"
                    name="length"
                    className="field"
                  />
                </label>
                <label className="text-sm">
                  PDF page (optional)
                  <input type="number" min="1" name="page" className="field" />
                </label>
                <label className="text-sm">
                  Exact replacement in saved SOAP, for corrections
                  <input name="correction" className="field" maxLength={1000} />
                </label>
                <label className="text-sm sm:col-span-2">
                  Claim review notes
                  <textarea name="note" className="field" maxLength={1000} />
                </label>
                <div>
                  <button className="button">Save claim decision</button>
                </div>
              </form>
            )}
            {reviews.map((review) => (
              <div
                key={review.id}
                className="space-y-1 border-t border-border py-2 text-sm"
              >
                <p>
                  {review.decision} · Draft revision {review.revision} ·{" "}
                  <time dateTime={review.reviewed_at}>
                    {review.reviewed_at.slice(0, 10)}
                  </time>
                </p>
                {review.source_kind && (
                  <p className="break-all">
                    {review.source_kind} {review.source_locator}{" "}
                    {review.document_page && `· Page ${review.document_page}`}
                  </p>
                )}
                {review.source_kind === "document" && review.source_locator && (
                  <a
                    className="text-primary underline"
                    href={`/api/care/documents?path=${encodeURIComponent(review.source_locator)}`}
                  >
                    Download cited document
                  </a>
                )}
                {review.source_kind === "audio" &&
                  review.source_locator &&
                  review.span_start !== null && (
                    <CitedAudio
                      path={review.source_locator}
                      seconds={review.span_start}
                    />
                  )}
                {review.source_excerpt && (
                  <blockquote className="whitespace-pre-wrap break-words border-l-2 border-primary pl-2">
                    {review.source_excerpt}
                  </blockquote>
                )}
                {review.correction && (
                  <p className="break-words">Correction: {review.correction}</p>
                )}
                {review.note && (
                  <p className="whitespace-pre-wrap break-words">
                    {review.note}
                  </p>
                )}
              </div>
            ))}
          </details>
        );
      })}
    </section>
  );
}
