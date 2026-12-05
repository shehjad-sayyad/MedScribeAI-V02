import { CitedAudio } from "@/app/care/cited-audio";
import Link from "next/link";
import { z } from "zod";
import { notFound, redirect } from "next/navigation";
import { RecordView, type RecordRow } from "@/app/care/workspace";
import { createClient } from "@/lib/supabase/server";
import { decideReview } from "./actions";

export const metadata = {
  title: "Independent clinical reviews",
  robots: { index: false },
};

type Review = Pick<
  RecordRow,
  "version" | "subjective" | "objective" | "assessment" | "plan" | "medications"
> & {
  task_id: string;
  revision: number;
  assigned_at: string;
  clinic: string;
  branch: string;
};

type Evidence = {
  claim_id: string;
  section: string;
  claim_text: string;
  decision: string | null;
  review_revision: number | null;
  source_kind: string | null;
  source_reference: string | null;
  source_excerpt: string | null;
  span_start: number | null;
  span_length: number | null;
  document_page: number | null;
  correction: string | null;
  reviewed_at: string | null;
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ result?: string; evidence?: string }>;
}) {
  const client = await createClient();
  if (!client || !(await client.auth.getUser()).data.user) redirect("/login");
  const [locations, { data, error }] = await Promise.all([
    client.rpc("care_locations"),
    client.rpc("care_cosign_inbox"),
  ]);
  if (locations.error)
    throw new Error("Clinical workspace access could not be loaded");
  if (
    !(locations.data ?? []).some(
      (location: { role: string }) => location.role === "DOCTOR",
    )
  )
    notFound();

  if (error) throw new Error("Independent reviews could not be loaded");
  const reviews = (data ?? []) as Review[];
  const { result, evidence: selected } = await searchParams;
  const task = z.uuid().safeParse(selected);
  if (
    selected &&
    (!task.success || !reviews.some((item) => item.task_id === task.data))
  )
    notFound();
  const [source, cited] = task.success
    ? await Promise.all([
        client.rpc("care_cosign_evidence", { task: task.data }),
        client.rpc("care_cosign_cited_documents", { task: task.data }),
      ])
    : [null, null];
  if (source?.error || cited?.error)
    throw new Error("Review evidence could not be loaded");
  const evidence = (source?.data ?? []) as Evidence[];
  const citedDocuments = (cited?.data ?? []) as {
    path: string;
    page_number: number | null;
  }[];

  return (
    <section className="wrap space-y-6 py-8">
      <Link href="/doctor" className="text-sm text-primary underline">
        Doctor workspace
      </Link>
      <h1 className="text-3xl font-bold">Independent clinical reviews</h1>
      <p className="text-muted-foreground">
        Review the assigned saved version. Co-signing is an internal clinical
        approval.
      </p>
      {result === "failed" && (
        <p role="alert">
          The review could not be saved. Check your assignment and revision. A
          change request needs a comment.
        </p>
      )}
      {result === "saved" && <p role="status">Review decision saved.</p>}
      {!reviews.length && <p>No pending assignments.</p>}
      {reviews.map((review) => (
        <article
          key={review.task_id}
          className="brand-panel space-y-4 p-4 sm:p-6"
        >
          <h2 className="text-lg font-semibold">
            {review.clinic} · {review.branch}
          </h2>
          <p className="text-sm">
            Assigned{" "}
            <time dateTime={review.assigned_at}>
              {new Date(review.assigned_at).toISOString().slice(0, 10)}
            </time>{" "}
            · Revision {review.revision}
          </p>
          <RecordView
            record={{
              ...review,
              id: review.task_id,
              visit_id: "",
              medication: "",
              dosage: "",
              frequency: "",
              duration: "",
              instructions: "",
            }}
          />
          {selected === review.task_id ? (
            <section className="space-y-3 rounded-lg border border-border p-3">
              <h3 className="font-semibold">Evidence for assigned revision</h3>
              {!evidence.length && (
                <p className="text-sm">
                  No claim citations are recorded for this review.
                </p>
              )}
              {citedDocuments.length > 0 && (
                <ul className="space-y-2">
                  {citedDocuments.map(({ path, page_number }) => (
                    <li key={`${path}:${page_number}`}>
                      <a
                        className="text-sm text-primary underline"
                        href={`/api/care/documents?path=${encodeURIComponent(path)}`}
                      >
                        Download cited {path.split("/")[2]}
                        {page_number && ` · page ${page_number}`}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
              {evidence.map((item) => (
                <article
                  key={`${item.claim_id}-${item.reviewed_at}`}
                  className="space-y-1 border-t border-border pt-2 text-sm"
                >
                  <p className="font-semibold">
                    {item.section} · {item.claim_text}
                  </p>
                  <p>
                    {item.decision ?? "Unreviewed"}
                    {item.review_revision &&
                      ` · Draft revision ${item.review_revision}`}
                  </p>
                  {item.source_kind && (
                    <p>
                      {item.source_kind}{" "}
                      {item.source_kind !== "audio" && item.source_reference}{" "}
                      {item.document_page && `· Page ${item.document_page}`}
                      {item.source_kind === "transcript" &&
                        item.span_start !== null &&
                        ` · Transcript span at ${item.span_start}, length ${item.span_length}`}
                    </p>
                  )}
                  {item.source_kind === "audio" &&
                    item.span_start !== null &&
                    (item.source_reference ? (
                      <CitedAudio
                        path={item.source_reference}
                        seconds={item.span_start}
                      />
                    ) : (
                      <p>Recording offset {item.span_start}s</p>
                    ))}
                  {item.source_excerpt && (
                    <blockquote className="whitespace-pre-wrap break-words border-l-2 border-primary pl-3">
                      {item.source_excerpt}
                    </blockquote>
                  )}
                  {item.correction && <p>Correction: {item.correction}</p>}
                </article>
              ))}
            </section>
          ) : (
            <Link
              className="text-primary underline"
              href={`/doctor/reviews?evidence=${review.task_id}`}
            >
              Open assigned evidence
            </Link>
          )}
          <form action={decideReview} className="space-y-3">
            <input type="hidden" name="task" value={review.task_id} />
            <input type="hidden" name="expected" value={review.revision} />
            <label className="block text-sm">
              Review comment
              <textarea className="field" name="note" maxLength={2000} />
            </label>
            <div className="flex flex-wrap gap-2">
              <button className="button" name="outcome" value="approved">
                Co-sign record
              </button>
              <button
                className="button button-outline"
                name="outcome"
                value="changes_requested"
              >
                Request changes
              </button>
            </div>
          </form>
        </article>
      ))}
    </section>
  );
}
