"use client";

import { useActionState, useState } from "react";
import { reviewOrganization } from "@/app/platform/organizations/actions";
import { Button } from "@/components/ui/button";

export function OnboardingReview({ id, name }: { id: string; name: string }) {
  const [state, action, pending] = useActionState(reviewOrganization, {});
  const [decision, setDecision] = useState<"approve" | "decline">();

  if (!decision)
    return (
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" onClick={() => setDecision("approve")}>
          Approve
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => setDecision("decline")}
        >
          Decline
        </Button>
      </div>
    );

  return (
    <form action={action} className="mt-3 flex flex-wrap items-center gap-2">
      <input type="hidden" name="requestId" value={id} />
      <input type="hidden" name="decision" value={decision} />
      <p className="basis-full text-sm">
        Confirm that you want to {decision} the onboarding request for {name}.
      </p>
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Confirm decision"}
      </Button>
      <Button
        type="button"
        variant="outline"
        disabled={pending}
        onClick={() => setDecision(undefined)}
      >
        Cancel
      </Button>
      {state.error && (
        <p role="alert" className="basis-full text-sm text-red-700">
          {state.error}
        </p>
      )}
      {state.message && (
        <p role="status" className="basis-full text-sm text-emerald-800">
          {state.message}
        </p>
      )}
    </form>
  );
}
