export function CitedAudio({
  path,
  seconds,
}: {
  path: string;
  seconds: number;
}) {
  const source = `/api/care/documents?path=${encodeURIComponent(path)}&play=1#t=${seconds}`;
  return (
    <div>
      <p>Clinician-entered recording offset {seconds}s</p>
      {/* Consultation evidence uses the separately displayed transcript when available. */}
      <audio
        aria-label={`Cited recording at ${seconds} seconds`}
        className="max-w-full"
        controls
        preload="none"
        src={source}
      />
    </div>
  );
}
