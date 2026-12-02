"use client";

import { useActionState } from "react";
import { requestOrganization } from "@/app/workspace/actions";
import { Button } from "@/components/ui/button";

export function OrganizationRequest() {
  const [state, action, pending] = useActionState(requestOrganization, {});
  return (
    <form action={action} className="mt-4 max-w-md space-y-3">
      <label className="block text-sm font-semibold">
        Organization name
        <input
          className="field mt-1.5 font-normal"
          name="name"
          minLength={2}
          maxLength={150}
          required
        />
      </label>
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
      <Button disabled={pending}>
        {pending ? "Submitting…" : "Request onboarding"}
      </Button>
    </form>
  );
}
