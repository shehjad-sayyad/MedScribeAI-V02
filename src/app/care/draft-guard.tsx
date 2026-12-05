"use client";

import { useEffect, useRef, useState } from "react";
import { compareDraft } from "./draft-comparison";
import { loadDraftForComparison, saveDraftAutomatically } from "./actions";

const messages = {
  idle: "",
  pending: "Unsaved edits",
  blocked: "Save the draft before taking another action on this page.",
  saving: "Saving draft…",
  saved: "Draft saved",
  failed:
    "Autosave failed. Check the inputs and connection, then retry or save manually.",
  conflict:
    "This draft changed elsewhere. Your edits are still here. Compare the saved revision before deciding which edits to keep.",
};

export function DraftGuard({ autosave }: { autosave: boolean }) {
  const marker = useRef<HTMLParagraphElement>(null);
  const retry = useRef<() => void>(() => {});
  const compare = useRef<() => void>(() => {});
  const resolve = useRef<() => void>(() => {});
  const discard = useRef<() => void>(() => {});
  const [comparison, setComparison] = useState<{
    revision: number;
    fields: ReturnType<typeof compareDraft>;
  }>();
  const [compareMessage, setCompareMessage] = useState("");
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
    let inspected: Awaited<ReturnType<typeof loadDraftForComparison>> = null;
    let comparing = false;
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
          if (conflict) {
            inspected = null;
            setComparison(undefined);
            setCompareMessage("");
          }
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
    compare.current = async () => {
      if (!conflict || comparing) return;
      comparing = true;
      inspected = null;
      setComparison(undefined);
      setCompareMessage("Loading saved revision…");
      try {
        const local = new FormData(form);
        inspected = await loadDraftForComparison(
          local.get("visit"),
          local.get("version"),
        );
        if (disposed) return;
        setComparison(
          inspected
            ? {
                revision: inspected.revision,
                fields: compareDraft(new FormData(form), inspected.fields),
              }
            : undefined,
        );
        setCompareMessage(
          inspected
            ? ""
            : "The saved draft is unavailable or has moved to another version. Your edits remain in the form.",
        );
      } catch {
        if (!disposed)
          setCompareMessage("Could not load the saved draft. Try again.");
      } finally {
        comparing = false;
      }
    };
    resolve.current = () => {
      if (!conflict || !inspected || !revision || comparing) return;
      if (
        !window.confirm(
          `Save the current form over saved revision ${inspected.revision}?`,
        )
      )
        return;
      revision.value = String(inspected.revision);
      inspected = null;
      conflict = false;
      setComparison(undefined);
      schedule(0);
    };
    discard.current = () => {
      if (
        !window.confirm(
          "Discard these unsaved edits and reload the saved draft?",
        )
      )
        return;
      savedGeneration = generation;
      window.location.reload();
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
      if (conflict && inspected)
        setComparison({
          revision: inspected.revision,
          fields: compareDraft(new FormData(form), inspected.fields),
        });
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
      {status === "conflict" && (
        <section
          aria-label="Draft conflict"
          className="my-3 space-y-3 rounded-lg border border-border p-3"
        >
          <button
            type="button"
            className="button button-outline"
            onClick={() => compare.current()}
          >
            Compare saved draft
          </button>
          {compareMessage && <p role="status">{compareMessage}</p>}
          {comparison && (
            <>
              <p className="font-semibold">
                Saved revision {comparison.revision}
              </p>
              {!comparison.fields.length && (
                <p>The current form matches the saved values.</p>
              )}
              {comparison.fields.map(({ name, label, local, remote }) => (
                <div
                  key={name}
                  className="space-y-1 border-t border-border pt-2"
                >
                  <p className="font-semibold">{label}</p>
                  <div className="grid min-w-0 gap-2 sm:grid-cols-2">
                    <p className="min-w-0 whitespace-pre-wrap break-words">
                      <strong>Current form</strong>
                      {`\n${local || "Empty"}`}
                    </p>
                    <p className="min-w-0 whitespace-pre-wrap break-words">
                      <strong>Saved draft</strong>
                      {`\n${remote || "Empty"}`}
                    </p>
                  </div>
                </div>
              ))}
              <button
                type="button"
                className="button"
                onClick={() => resolve.current()}
              >
                Save current form
              </button>
            </>
          )}
          <button
            type="button"
            className="button button-outline"
            onClick={() => discard.current()}
          >
            Discard edits and reload
          </button>
        </section>
      )}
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
