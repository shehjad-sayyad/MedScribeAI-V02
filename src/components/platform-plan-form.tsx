"use client";

import { useActionState } from "react";
import { savePlan } from "@/app/platform/plans/actions";
import { Button } from "@/components/ui/button";

export type PlanRow = {
  id: string;
  code: string;
  name: string;
  branch_limit: number;
  staff_limit: number;
  active: boolean;
};

export function PlatformPlanForm({ plan }: { plan?: PlanRow }) {
  const [state, action, pending] = useActionState(savePlan, {});
  return (
    <form action={action} className="mt-4 grid gap-4 sm:grid-cols-2">
      <label className="text-sm font-semibold">
        Plan code
        <input
          name="code"
          className="field mt-1 font-normal"
          defaultValue={plan?.code}
          readOnly={Boolean(plan)}
          pattern="[a-z][a-z0-9_]{1,39}"
          required
        />
      </label>
      <label className="text-sm font-semibold">
        Plan name
        <input
          name="name"
          className="field mt-1 font-normal"
          defaultValue={plan?.name}
          minLength={2}
          maxLength={100}
          required
        />
      </label>
      <label className="text-sm font-semibold">
        Branch limit
        <input
          name="branches"
          className="field mt-1 font-normal"
          type="number"
          defaultValue={plan?.branch_limit}
          min={1}
          max={1000}
          required
        />
      </label>
      <label className="text-sm font-semibold">
        Staff limit
        <input
          name="staff"
          className="field mt-1 font-normal"
          type="number"
          defaultValue={plan?.staff_limit}
          min={1}
          max={100000}
          required
        />
      </label>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input
          name="active"
          type="checkbox"
          defaultChecked={plan?.active ?? true}
        />{" "}
        Available for new assignments
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-red-700 sm:col-span-2">
          {state.error}
        </p>
      )}
      {state.message && (
        <p role="status" className="text-sm text-emerald-800 sm:col-span-2">
          {state.message}
        </p>
      )}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save plan"}
        </Button>
      </div>
    </form>
  );
}
