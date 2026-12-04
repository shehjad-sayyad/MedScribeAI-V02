"use client";

import { useState, type ReactNode } from "react";

export function TranscriptSegmentSearch({
  segments,
}: {
  segments: { position: number; text: string; content: ReactNode }[];
}) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLocaleLowerCase();
  const matches = segments.filter(({ text }) =>
    text.toLocaleLowerCase().includes(needle),
  );

  return (
    <>
      <label className="block text-sm">
        Search transcript segments
        <input
          className="field"
          value={query}
          maxLength={120}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      {!matches.length && (
        <p className="text-sm" role="status">
          {needle ? "No matching segments." : "No transcript segments entered."}
        </p>
      )}
      {matches.map(({ position, content }) => (
        <div key={position}>{content}</div>
      ))}
    </>
  );
}
