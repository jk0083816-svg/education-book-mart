import type { CallMode } from "./video-call-rules";

/**
 * A pretend camera and microphone for the on-screen call test, used when the
 * browser can't or won't share the real ones. The picture is an animated face
 * and the sound is a soft "talking" hum, so the call, video and sound bars can
 * all be checked. Everything stops itself once its tracks are stopped.
 */
export function canSimulateMedia(): boolean {
  if (typeof window === "undefined") return false;
  const hasAudio = !!(window.AudioContext ?? (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext);
  const hasCanvas = typeof HTMLCanvasElement !== "undefined" && "captureStream" in HTMLCanvasElement.prototype;
  return hasAudio && hasCanvas;
}

function cssColor(name: string, fallback: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

export function createSimulatedStream(mode: CallMode, who: "buyer" | "shop"): MediaStream {
  if (!canSimulateMedia()) throw new Error("This browser can't run a simulated call.");
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctor();

  // "Voice": a soft tone whose loudness rises and falls like speech.
  const pitch = who === "buyer" ? 220 : 330;
  const syllable = who === "buyer" ? 3 : 2.3;
  const tone = ctx.createOscillator();
  tone.type = "triangle";
  tone.frequency.value = pitch;
  const amp = ctx.createGain();
  amp.gain.value = 0.09;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = syllable;
  const lfoDepth = ctx.createGain();
  lfoDepth.gain.value = 0.09;
  lfo.connect(lfoDepth).connect(amp.gain);
  const out = ctx.createMediaStreamDestination();
  tone.connect(amp).connect(out);
  tone.start();
  lfo.start();

  const resume = () => void ctx.resume().catch(() => {});
  resume();
  window.addEventListener("pointerdown", resume);
  window.addEventListener("keydown", resume);

  const tracks: MediaStreamTrack[] = [...out.stream.getAudioTracks()];
  let raf = 0;

  if (mode === "video") {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 480;
    const g = canvas.getContext("2d");
    const bg = cssColor(who === "buyer" ? "--primary" : "--navy-deep", "#1d2b5c");
    const accent = cssColor("--brand", "#f07a1a");
    const light = cssColor("--primary-foreground", "#ffffff");
    const t0 = performance.now();
    const draw = () => {
      if (!g) return;
      const t = (performance.now() - t0) / 1000;
      const talk = (Math.sin(t * syllable * Math.PI * 2) + 1) / 2;
      g.fillStyle = bg;
      g.fillRect(0, 0, 640, 480);
      // soft moving rings
      g.strokeStyle = accent;
      g.globalAlpha = 0.25;
      for (let i = 0; i < 3; i++) {
        g.lineWidth = 4;
        g.beginPath();
        g.arc(320, 230, 150 + ((t * 40 + i * 50) % 150), 0, Math.PI * 2);
        g.stroke();
      }
      g.globalAlpha = 1;
      // face
      const sway = Math.sin(t * 1.2) * 12;
      g.fillStyle = accent;
      g.beginPath();
      g.arc(320 + sway, 230, 120, 0, Math.PI * 2);
      g.fill();
      // eyes (blink every few seconds)
      const blink = t % 4 < 0.15 ? 0.15 : 1;
      g.fillStyle = light;
      for (const dx of [-42, 42]) {
        g.beginPath();
        g.ellipse(320 + sway + dx, 200, 14, 18 * blink, 0, 0, Math.PI * 2);
        g.fill();
      }
      // mouth opens with the "voice"
      g.beginPath();
      g.ellipse(320 + sway, 285, 36, 6 + talk * 22, 0, 0, Math.PI * 2);
      g.fill();
      // body
      g.fillStyle = light;
      g.globalAlpha = 0.85;
      g.beginPath();
      g.ellipse(320 + sway, 500, 190, 120, 0, Math.PI, 0);
      g.fill();
      g.globalAlpha = 1;
      raf = requestAnimationFrame(draw);
    };
    draw();
    tracks.unshift(...canvas.captureStream(30).getVideoTracks());
  }

  const stream = new MediaStream(tracks);
  // Clean up once every track has been stopped.
  const watch = setInterval(() => {
    if (tracks.every((t) => t.readyState === "ended")) {
      clearInterval(watch);
      cancelAnimationFrame(raf);
      window.removeEventListener("pointerdown", resume);
      window.removeEventListener("keydown", resume);
      try {
        tone.stop();
        lfo.stop();
      } catch {
        /* already stopped */
      }
      void ctx.close().catch(() => {});
    }
  }, 1000);
  return stream;
}
