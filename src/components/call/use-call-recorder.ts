import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

/**
 * Records the sound of both sides of a call (your microphone + the other person)
 * in the browser. When recording stops, the file is downloaded to this device.
 */
export function useCallRecorder(local: MediaStream | null, remote: MediaStream | null, live: boolean) {
  const [recording, setRecording] = useState(false);
  const recRef = useRef<{ recorder: MediaRecorder; ctx: AudioContext } | null>(null);

  const stop = useCallback(() => {
    const cur = recRef.current;
    recRef.current = null;
    setRecording(false);
    if (cur && cur.recorder.state !== "inactive") cur.recorder.stop();
  }, []);

  const start = useCallback(() => {
    if (typeof MediaRecorder === "undefined") {
      toast.error("This browser can't record calls.");
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) {
      toast.error("This browser can't record calls.");
      return;
    }
    const streams = [local, remote].filter((s): s is MediaStream => !!s && s.getAudioTracks().length > 0);
    if (streams.length === 0) {
      toast.error("There's no sound to record yet.");
      return;
    }
    const ctx = new Ctor();
    const dest = ctx.createMediaStreamDestination();
    for (const s of streams) ctx.createMediaStreamSource(s).connect(dest);
    void ctx.resume().catch(() => {});

    const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((t) => MediaRecorder.isTypeSupported?.(t));
    let recorder: MediaRecorder;
    try {
      recorder = type ? new MediaRecorder(dest.stream, { mimeType: type }) : new MediaRecorder(dest.stream);
    } catch {
      void ctx.close().catch(() => {});
      toast.error("Couldn't start recording.");
      return;
    }
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    recorder.onstop = () => {
      void ctx.close().catch(() => {});
      if (chunks.length === 0) return;
      const mime = recorder.mimeType || type || "audio/webm";
      const ext = mime.includes("mp4") ? "m4a" : mime.includes("ogg") ? "ogg" : "webm";
      const blob = new Blob(chunks, { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
      a.href = url;
      a.download = `call-recording-${stamp}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      toast.success("Call recording saved to your downloads.");
    };
    recorder.start(1000);
    recRef.current = { recorder, ctx };
    setRecording(true);
  }, [local, remote]);

  const toggle = useCallback(() => (recRef.current ? stop() : start()), [start, stop]);

  // Stop (and save) when the call ends or this screen closes.
  useEffect(() => {
    if (!live) stop();
  }, [live, stop]);
  useEffect(() => stop, [stop]);

  return { recording, toggle };
}
