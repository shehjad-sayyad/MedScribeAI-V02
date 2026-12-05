"use client";

import { useState } from "react";
import { draftTextFields } from "./draft-comparison";

const soapFields = draftTextFields.filter(([name]) => name !== "transcript");

export function SoapCopy({
  field,
}: {
  field?: (typeof soapFields)[number][0];
}) {
  const [message, setMessage] = useState("");
  const section = soapFields.find(([name]) => name === field);

  async function copy(form: HTMLFormElement | null) {
    if (!form) return;
    const data = new FormData(form);
    const text = section
      ? String(data.get(section[0]) ?? "").trim()
      : soapFields
          .map(
            ([name, label]) =>
              `${label}\n${String(data.get(name) ?? "").trim()}`,
          )
          .join("\n\n");
    if (!text) {
      setMessage("This section is empty.");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Copied.");
    } catch {
      setMessage("Clipboard access is unavailable.");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        className="button button-outline"
        onClick={(event) => void copy(event.currentTarget.form)}
      >
        {section ? `Copy ${section[1].toLowerCase()}` : "Copy SOAP for EHR"}
      </button>
      {message && (
        <span className="text-xs" aria-live="polite">
          {message}
        </span>
      )}
    </div>
  );
}
