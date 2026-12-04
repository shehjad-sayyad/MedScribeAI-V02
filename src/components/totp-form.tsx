"use client";

import { useActionState } from "react";
import { enrollTotp, verifyTotp } from "@/app/workspace/security/actions";
import { Button } from "@/components/ui/button";

function VerifyForm({
  factorId,
  platform,
}: {
  factorId: string;
  platform?: boolean;
}) {
  const [state, action, pending] = useActionState(verifyTotp, {});
  return (
    <form action={action} className="mt-5 space-y-4">
      <input type="hidden" name="factorId" value={factorId} />
      {platform && <input type="hidden" name="platform" value="1" />}
      <label className="block text-sm font-semibold">
        Authenticator code
        <input
          className="field mt-1.5 font-normal"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
        />
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-red-700">
          {state.error}
        </p>
      )}
      <Button disabled={pending}>
        {pending ? "Verifying…" : "Verify code"}
      </Button>
    </form>
  );
}

export function TotpForm({
  factorId,
  platform,
}: {
  factorId?: string;
  platform?: boolean;
}) {
  const [enrollment, start, pending] = useActionState(enrollTotp, {});
  if (factorId) return <VerifyForm factorId={factorId} platform={platform} />;
  if (enrollment.factorId && enrollment.secret)
    return (
      <>
        <p className="mt-5 text-sm">
          Add a time-based account in your authenticator app using this setup
          key. Keep it private.
        </p>
        <code className="mt-2 block break-all rounded bg-slate-100 p-3 text-sm">
          {enrollment.secret}
        </code>
        <VerifyForm factorId={enrollment.factorId} platform={platform} />
      </>
    );
  return (
    <form action={start} className="mt-5 space-y-3">
      {enrollment.error && (
        <p role="alert" className="text-sm text-red-700">
          {enrollment.error}
        </p>
      )}
      <Button disabled={pending}>
        {pending ? "Preparing setup…" : "Set up authenticator"}
      </Button>
    </form>
  );
}
