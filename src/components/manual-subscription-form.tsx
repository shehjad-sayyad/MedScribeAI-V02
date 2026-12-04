"use client";

import { useActionState } from "react";
import { assignSubscription } from "@/app/platform/subscriptions/actions";
import { Button } from "@/components/ui/button";

export function ManualSubscriptionForm({
  organizations,
  plans,
}: {
  organizations: { id: string; name: string }[];
  plans: { id: string; name: string; active: boolean }[];
}) {
  const [state, action, pending] = useActionState(assignSubscription, {});
  return (
    <form action={action} className="mt-4 grid gap-4 sm:grid-cols-2">
      <div className="text-sm font-semibold">
        <label htmlFor="subscription-organization">Organization</label>
        <select
          id="subscription-organization"
          name="organization"
          className="field mt-1 font-normal"
          required
          defaultValue=""
        >
          <option value="" disabled>
            Select an organization
          </option>
          {organizations.map((organization) => (
            <option value={organization.id} key={organization.id}>
              {organization.name}
            </option>
          ))}
        </select>
      </div>
      <div className="text-sm font-semibold">
        <label htmlFor="subscription-plan">Plan</label>
        <select
          id="subscription-plan"
          name="plan"
          className="field mt-1 font-normal"
          required
          defaultValue=""
        >
          <option value="" disabled>
            Select a plan
          </option>
          {plans.map((plan) => (
            <option value={plan.id} key={plan.id}>
              {plan.name}
              {plan.active ? "" : " (ended only)"}
            </option>
          ))}
        </select>
      </div>
      <div className="text-sm font-semibold">
        <label htmlFor="subscription-state">Status</label>
        <select
          id="subscription-state"
          name="state"
          className="field mt-1 font-normal"
        >
          <option value="active">Active</option>
          <option value="trial">Trial</option>
          <option value="ended">Ended</option>
        </select>
      </div>
      <label className="text-sm font-semibold">
        Trial end date (for trials)
        <input name="trialEnd" className="field mt-1 font-normal" type="date" />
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
          {pending ? "Assigning…" : "Assign manually"}
        </Button>
      </div>
    </form>
  );
}
