"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { setStatus } from "@/app/platform/organizations/[id]/actions";

export function OrganizationStatus({
  id,
  status,
}: {
  id: string;
  status: "active" | "suspended";
}) {
  const [confirm, setConfirm] = useState(false);
  const [state, action, pending] = useActionState(setStatus, {});
  const next = status === "active" ? "suspended" : "active";
  const label =
    next === "suspended" ? "Suspend organization" : "Reactivate organization";

  if (!confirm)
    return (
      <Button type="button" variant="outline" onClick={() => setConfirm(true)}>
        {label}
      </Button>
    );
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="organizationId" value={id} />
      <input type="hidden" name="next" value={next} />
      <p className="text-sm">
        {next === "suspended"
          ? "Suspension removes tenant access for members."
          : "Reactivation restores access for active members."}
      </p>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : label}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => setConfirm(false)}
        >
          Cancel
        </Button>
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-red-700">
          {state.error}
        </p>
      )}
      {state.message && (
        <p role="status" className="text-sm text-emerald-800">
          {state.message}
        </p>
      )}
    </form>
  );
}
