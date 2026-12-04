"use client";

import { useActionState, useState } from "react";
import { submitInquiry } from "@/app/contact/actions";
import { Button } from "@/components/ui/button";

export function InquiryForm({
  kind,
  available,
}: {
  kind: "contact" | "demo";
  available: boolean;
}) {
  const [state, action, pending] = useActionState(submitInquiry, {
    status: "idle" as const,
    message: "",
  });
  const [fields, setFields] = useState({ name: "", email: "", message: "" });

  if (!available)
    return (
      <p className="mt-5 rounded-lg border border-border bg-white p-4 text-sm">
        Submissions are unavailable in this environment.
      </p>
    );
  if (state.status === "success")
    return (
      <p
        role="status"
        className="mt-5 rounded-lg bg-emerald-50 p-4 text-emerald-800"
      >
        {state.message}
      </p>
    );

  return (
    <form
      action={action}
      className="mt-7 space-y-5 rounded-xl border border-border bg-white p-5 sm:p-7"
    >
      <input type="hidden" name="kind" value={kind} />
      <label className="block text-sm font-semibold">
        Name
        <input
          className="field mt-1.5 font-normal"
          name="name"
          autoComplete="name"
          minLength={2}
          maxLength={100}
          value={fields.name}
          onChange={(event) =>
            setFields({ ...fields, name: event.target.value })
          }
          required
        />
      </label>
      <label className="block text-sm font-semibold">
        Email
        <input
          className="field mt-1.5 font-normal"
          type="email"
          name="email"
          autoComplete="email"
          maxLength={254}
          value={fields.email}
          onChange={(event) =>
            setFields({ ...fields, email: event.target.value })
          }
          required
        />
      </label>
      <label className="block text-sm font-semibold">
        Message
        <textarea
          className="field mt-1.5 font-normal"
          name="message"
          rows={5}
          minLength={10}
          maxLength={2000}
          value={fields.message}
          onChange={(event) =>
            setFields({ ...fields, message: event.target.value })
          }
          required
        />
      </label>
      {state.status === "error" && (
        <p role="alert" className="text-sm text-red-700">
          {state.message}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending
          ? "Sending…"
          : kind === "demo"
            ? "Request a demo"
            : "Send message"}
      </Button>
    </form>
  );
}
