"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

const maxBytes = 8 * 1024 * 1024;

export function DocumentControls({
  visit,
  recording = false,
}: {
  visit: string;
  recording?: boolean;
}) {
  const router = useRouter();
  const recorder = useRef<MediaRecorder | null>(null);
  const mounted = useRef(false);
  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [consent, setConsent] = useState(false);
  const [clip, setClip] = useState<{ data: Blob; url: string } | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const current = recorder.current;
      if (!current) return;
      current.ondataavailable = null;
      current.onstop = null;
      if (current.state !== "inactive") current.stop();
      current.stream.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(
    () => () => {
      if (clip) URL.revokeObjectURL(clip.url);
    },
    [clip],
  );

  function clearClip() {
    setClip(null);
  }

  async function start() {
    if (!consent || active || starting) return;
    setStarting(true);
    setStatus("");
    try {
      if (
        !navigator.mediaDevices ||
        !window.MediaRecorder?.isTypeSupported("audio/webm")
      )
        throw new Error("This browser cannot record WebM audio.");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      try {
        const current = new MediaRecorder(stream, { mimeType: "audio/webm" });
        const chunks: Blob[] = [];
        let size = 0;
        let overflow = false;
        current.ondataavailable = (event) => {
          size += event.data.size;
          if (size <= maxBytes) chunks.push(event.data);
          else {
            overflow = true;
            if (current.state === "recording") current.stop();
          }
        };
        current.onstop = () => {
          stream.getTracks().forEach((track) => track.stop());
          setActive(false);
          recorder.current = null;
          if (overflow) {
            setStatus("The recording exceeded the upload limit.");
            return;
          }
          const data = new Blob(chunks, { type: "audio/webm" });
          setClip({ data, url: URL.createObjectURL(data) });
        };
        clearClip();
        recorder.current = current;
        current.start(1000);
        setActive(true);
      } catch (error) {
        stream.getTracks().forEach((track) => track.stop());
        throw error;
      }
    } catch {
      setStatus(
        "Recording could not start. Verify microphone access and WebM support.",
      );
    } finally {
      if (mounted.current) setStarting(false);
    }
  }

  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    if (recording && clip)
      data.set(
        "file",
        new File([clip.data], "recording.webm", { type: "audio/webm" }),
      );
    const file = data.get("file");
    if (!(file instanceof File) || file.size === 0 || file.size > maxBytes) {
      setStatus("Choose a file up to 8 MiB.");
      return;
    }
    setStatus("");
    setProgress(0);
    const request = new XMLHttpRequest();
    request.open("POST", "/api/care/documents");
    request.timeout = 30_000;
    request.upload.onprogress = (event) => {
      if (event.lengthComputable)
        setProgress(Math.round((100 * event.loaded) / event.total));
    };
    function complete(success: boolean) {
      setProgress(null);
      setStatus(
        success
          ? "Private upload saved."
          : "Upload failed. Check the file format and visit status.",
      );
      if (success) {
        clearClip();
        router.refresh();
      }
    }
    request.onload = () => complete(request.status === 201);
    request.onerror = request.ontimeout = () => complete(false);
    request.send(data);
  }

  return (
    <form onSubmit={upload} className="space-y-3 print:hidden">
      <input type="hidden" name="operation" value="upload" />
      <input type="hidden" name="visit" value={visit} />
      {recording ? (
        <div className="space-y-3">
          <input type="hidden" name="category" value="recording" />
          <label className="block text-sm">
            <input
              name="consent"
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              disabled={active}
            />{" "}
            I obtained consent to record this consultation.
          </label>
          <div className="flex flex-wrap gap-2">
            {active ? (
              <Button type="button" onClick={() => recorder.current?.stop()}>
                Stop recording
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                disabled={!consent || starting}
                onClick={start}
              >
                Start recording
              </Button>
            )}
            {clip && (
              <Button type="button" variant="outline" onClick={clearClip}>
                Discard recording
              </Button>
            )}
          </div>
          {clip && (
            <audio
              controls
              preload="metadata"
              src={clip.url}
              className="max-w-full"
              aria-label="Preview consultation recording"
            />
          )}
        </div>
      ) : (
        <>
          <label className="block text-sm">
            Document category{" "}
            <select
              name="category"
              className="ml-2 rounded border border-border p-2"
            >
              <option value="report">Medical report</option>
              <option value="reference">Reference document</option>
            </select>
          </label>
          <label className="block text-sm">
            Attach PDF, PNG, or JPEG{" "}
            <input
              name="file"
              required
              type="file"
              accept="application/pdf,image/png,image/jpeg"
              className="mt-2 block max-w-full"
            />
          </label>
        </>
      )}
      <Button
        disabled={
          progress !== null || (recording && (!clip || !consent || active))
        }
      >
        {recording ? "Save private recording" : "Upload private document"}
      </Button>
      {progress !== null && (
        <progress value={progress} max={100} aria-label="Upload progress" />
      )}
      {status && (
        <p role="status" className="text-sm">
          {status}
        </p>
      )}
    </form>
  );
}

export function RemoveRecording({ path }: { path: string }) {
  const router = useRouter();
  const [status, setStatus] = useState("");
  async function remove() {
    if (!window.confirm("Delete this recording?")) return;
    const body = new FormData();
    body.set("operation", "delete");
    body.set("path", path);
    try {
      const response = await fetch("/api/care/documents", {
        method: "POST",
        body,
      });
      if (!response.ok) throw new Error("Delete rejected");
      router.refresh();
    } catch {
      setStatus("The recording could not be deleted.");
    }
  }
  return (
    <div>
      <Button type="button" variant="outline" onClick={remove}>
        Delete recording
      </Button>
      {status && <p role="status">{status}</p>}
    </div>
  );
}

export function PrintRecord() {
  return (
    <Button
      type="button"
      variant="outline"
      className="print:hidden"
      onClick={() => window.print()}
    >
      Print or save as PDF
    </Button>
  );
}
