"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import {
  registerPatient,
  requestPasswordReset,
  resendVerification,
  signIn,
  updatePassword,
} from "@/app/auth/actions";

const forms = {
  login: { label: "Sign in", action: signIn, email: true, password: true },
  register: {
    label: "Create patient account",
    action: registerPatient,
    email: true,
    password: true,
  },
  resend: {
    label: "Send verification link",
    action: resendVerification,
    email: true,
    password: false,
  },
  resetRequest: {
    label: "Send reset link",
    action: requestPasswordReset,
    email: true,
    password: false,
  },
  reset: {
    label: "Update password",
    action: updatePassword,
    email: false,
    password: true,
  },
};

export function AuthForm({ mode }: { mode: keyof typeof forms }) {
  const form = forms[mode];
  const [state, action, pending] = useActionState(form.action, {});
  return (
    <form action={action} className="mt-6 space-y-4">
      {form.email && (
        <label className="block text-sm font-semibold">
          {mode === "resend" ? "Account email to verify" : "Email"}
          <input
            className="field mt-1.5 font-normal"
            type="email"
            name="email"
            autoComplete="email"
            maxLength={254}
            required
          />
        </label>
      )}
      {form.password && (
        <label className="block text-sm font-semibold">
          Password
          <input
            className="field mt-1.5 font-normal"
            type="password"
            name="password"
            autoComplete={
              mode === "login" ? "current-password" : "new-password"
            }
            minLength={mode === "login" ? undefined : 12}
            maxLength={72}
            required
          />
        </label>
      )}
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
      <Button type="submit" disabled={pending}>
        {pending ? "Working…" : form.label}
      </Button>
    </form>
  );
}
