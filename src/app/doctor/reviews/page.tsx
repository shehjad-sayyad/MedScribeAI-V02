import Link from "next/link";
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

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ result?: string }>;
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
  const { result } = await searchParams;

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
