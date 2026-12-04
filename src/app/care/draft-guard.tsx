"use client";

import { useEffect, useRef, useState } from "react";
import { saveDraftAutomatically } from "./actions";

const messages = {
  idle: "",
  pending: "Unsaved edits",
  blocked: "Save the draft before taking another action on this page.",
  saving: "Saving draft…",
  saved: "Draft saved",
  failed:
    "Autosave failed. Check the inputs and connection, then retry or save manually.",
  conflict:
    "This draft changed elsewhere. Your edits are still here. Keep a secure copy before reloading the latest draft.",
};

export function DraftGuard({ autosave }: { autosave: boolean }) {
  const marker = useRef<HTMLParagraphElement>(null);
  const retry = useRef<() => void>(() => {});
  const [status, setStatus] = useState<keyof typeof messages>("idle");
  const [savedAt, setSavedAt] = useState<string>();

  useEffect(() => {
    const form = marker.current?.closest("form");
    if (!form) return;
    const revision = form.querySelector<HTMLInputElement>(
      'input[name="revision"]',
    );
    let generation = 0;
    let savedGeneration = 0;
    let inFlight = false;
    let conflict = false;
    let disposed = false;
    let retried = false;
    let timer: ReturnType<typeof setTimeout>;

    async function save() {
      if (
        !form ||
        !revision ||
        inFlight ||
        conflict ||
        generation === savedGeneration
      )
        return;
      const sent = generation;
      inFlight = true;
      setStatus("saving");
      try {
        const result = await saveDraftAutomatically(new FormData(form));
        if (disposed) return;
        if (result.status === "saved") {
          revision.value = String(result.revision);
          savedGeneration = sent;
          setSavedAt(result.savedAt);
          setStatus(sent === generation ? "saved" : "pending");
          if (sent !== generation) schedule();
        } else {
          conflict = result.status === "conflict";
          setStatus(result.status);
        }
      } catch {
        if (disposed) return;
        setStatus("failed");
        if (navigator.onLine && !retried) {
          retried = true;
          schedule(2500);
        }
      } finally {
        inFlight = false;
      }
    }

    function schedule(delay = 1500) {
      clearTimeout(timer);
      timer = setTimeout(() => void save(), delay);
    }

    retry.current = () => {
      retried = false;
      schedule(0);
    };
    const mark = (event: Event) => {
      const target = event.target;
      if (
        !(
          target instanceof HTMLInputElement ||
          target instanceof HTMLTextAreaElement ||
          target instanceof HTMLSelectElement
        ) ||
        !target.name
      )
        return;
      generation++;
      retried = false;
      if (autosave && !conflict) {
        setStatus("pending");
        schedule();
      }
    };
    const submitted = (event: SubmitEvent) => {
      if (inFlight || conflict) {
        event.preventDefault();
        return;
      }
      clearTimeout(timer);
      savedGeneration = generation;
    };
    const online = () => {
      if (autosave && !conflict && generation !== savedGeneration) schedule();
    };
    const unload = (event: BeforeUnloadEvent) => {
      if (generation !== savedGeneration) event.preventDefault();
    };
    const leave = (event: MouseEvent) => {
      if (
        generation === savedGeneration ||
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (
        link &&
        link.getAttribute("target") !== "_blank" &&
        !window.confirm("Leave this encounter with unsaved changes?")
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const guardOtherForms = (event: SubmitEvent) => {
      if (!autosave || event.target === form || generation === savedGeneration)
        return;
      event.preventDefault();
      if (!conflict) setStatus("blocked");
    };
    document.addEventListener("submit", guardOtherForms, true);
    form.addEventListener("input", mark);
    form.addEventListener("submit", submitted);
    window.addEventListener("online", online);
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", leave, true);
    return () => {
      disposed = true;
      clearTimeout(timer);
      document.removeEventListener("submit", guardOtherForms, true);
      form.removeEventListener("input", mark);
      form.removeEventListener("submit", submitted);
      window.removeEventListener("online", online);
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", leave, true);
    };
  }, [autosave]);

  return (
    <div className="text-sm">
      <p ref={marker} role="status">
        {autosave && (messages[status] || "Autosave is on for this draft.")}
        {savedAt && (
          <>
            {" "}
            · Last saved{" "}
            <time dateTime={savedAt}>
              {new Date(savedAt).toLocaleTimeString()}
            </time>
          </>
        )}
      </p>
      {status === "failed" && (
        <button
          type="button"
          className="button button-outline mt-2"
          onClick={() => retry.current()}
        >
          Retry autosave
        </button>
      )}
      {status === "saved" && (
        <button
          type="button"
          className="button button-outline mt-2"
          onClick={() => window.location.reload()}
        >
          Refresh review and evidence
        </button>
      )}
    </div>
  );
}
