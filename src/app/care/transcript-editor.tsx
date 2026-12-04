"use client";

import { useId, useRef, useState } from "react";

export function TranscriptEditor({ initialText }: { initialText: string }) {
  const id = useId();
  const editor = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(initialText);
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");

  const words = text.trim() ? text.trim().split(/\s+/u).length : 0;
  const characters = Array.from(text).length;

  function findNext() {
    const field = editor.current;
    if (!field || !query) return;
    // Search original text so offsets remain correct across scripts.
    const after = text.indexOf(query, field.selectionEnd);
    const start = after >= 0 ? after : text.indexOf(query);
    if (start < 0) {
      setMessage("No exact match.");
      return;
    }
    field.focus();
    field.setSelectionRange(start, start + query.length);
    setMessage("Match selected.");
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Transcript copied.");
    } catch {
      setMessage(
        "Clipboard access failed. Select the transcript to copy it manually.",
      );
    }
  }

  return (
    <section className="space-y-2 rounded-lg border border-border p-3">
      <label htmlFor={id} className="block text-sm font-semibold">
        Manual transcript (internal)
      </label>
      <p id={`${id}-help`} className="text-sm text-muted-foreground">
        Enter or paste the original consultation text. Save draft to store your
        edits. Automatic transcription is unavailable.
      </p>
      <textarea
        ref={editor}
        id={id}
        aria-describedby={`${id}-help`}
        name="transcript"
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={8}
        maxLength={20000}
        dir="auto"
        className="field"
      />
      <p className="text-sm text-muted-foreground">
        {words} words · {characters} characters
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-sm">
          Find exact text
          <input
            className="field"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                findNext();
              }
            }}
          />
        </label>
        <button
          type="button"
          className="button button-outline"
          disabled={!query}
          onClick={findNext}
        >
          Find next
        </button>
        <button
          type="button"
          className="button button-outline"
          disabled={!text}
          onClick={copy}
        >
          Copy transcript
        </button>
        <button
          type="button"
          className="button button-outline"
          disabled={!text}
          onClick={() => {
            if (
              !window.confirm(
                "Clear this transcript draft? This change takes effect when you save.",
              )
            )
              return;
            // Use the native input event so the existing unsaved-draft guard observes this edit.
            const field = editor.current;
            if (!field) return;
            field.dispatchEvent(new Event("input", { bubbles: true }));
            setText("");
            setMessage("Transcript cleared from the draft.");
          }}
        >
          Clear transcript
        </button>
      </div>
      <p role="status" className="text-sm">
        {message}
      </p>
    </section>
  );
}
