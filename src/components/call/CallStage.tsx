import { useEffect, useRef, useState } from "react";
import { AudioLines, BatteryFull, Maximize2, Mic, MicOff, Phone, PhoneOff, ShoppingBag, Signal, Store, User, Video, VideoOff, Volume2, VolumeX, Wifi } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatCallDuration, type CallMode } from "@/lib/video-call-rules";
import { useCallRecorder } from "./use-call-recorder";

type Recorder = { recording: boolean; toggle: () => void };

/** Small pulsing red dot shown while recording. */
function RecDot({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("relative flex h-2.5 w-2.5", className)}>
      <span className="absolute inset-0 animate-ping rounded-full bg-destructive opacity-75" />
      <span className="relative h-2.5 w-2.5 rounded-full bg-destructive" />
    </span>
  );
}

/** Silent video element: picture only. Sound is played by RemoteAudio. */
function StreamVideo({ stream, mirrored, className }: { stream: MediaStream; mirrored?: boolean; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (v && v.srcObject !== stream) {
      v.srcObject = stream;
      void v.play().catch(() => {});
    }
  }, [stream]);
  return <video ref={ref} autoPlay playsInline muted className={cn("h-full w-full object-cover", mirrored && "-scale-x-100", className)} />;
}

/** Plays the other person's voice. Shows a tap-to-listen button if the browser blocks autoplay. */
function RemoteAudio({ stream, off }: { stream: MediaStream; off: boolean }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    const a = ref.current;
    if (!a) return;
    if (a.srcObject !== stream) a.srcObject = stream;
    a.muted = off;
    if (!off) a.play().then(() => setBlocked(false)).catch(() => setBlocked(true));
  }, [stream, off]);
  return (
    <>
      <audio ref={ref} autoPlay playsInline />
      {blocked && !off && (
        <button
          type="button"
          onClick={() => ref.current?.play().then(() => setBlocked(false)).catch(() => {})}
          className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-brand px-5 py-3 text-sm font-bold text-brand-foreground shadow-brand"
        >
          <Volume2 className="mr-2 inline h-4 w-4" /> Tap to hear the call
        </button>
      )}
    </>
  );
}

/** Live sound bars for a stream. Calls onSound once real sound is detected. */
export function SoundBars({ stream, className, onSound }: { stream: MediaStream | null; className?: string | undefined; onSound?: (() => void) | undefined }) {
  const barsRef = useRef<HTMLSpanElement>(null);
  const soundRef = useRef(onSound);
  soundRef.current = onSound;

  useEffect(() => {
    if (!stream || stream.getAudioTracks().length === 0) return;
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    const src = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    src.connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);
    let raf = 0;
    let reported = false;
    const tick = () => {
      analyser.getByteTimeDomainData(data);
      let peak = 0;
      for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
      const level = Math.min(1, peak / 50);
      if (!reported && level > 0.12) {
        reported = true;
        soundRef.current?.();
      }
      const bars = barsRef.current?.children;
      if (bars) {
        for (let i = 0; i < bars.length; i++) {
          const shape = [0.55, 0.85, 1, 0.85, 0.55][i] ?? 1;
          (bars[i] as HTMLElement).style.transform = `scaleY(${Math.max(0.15, level * shape)})`;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    void ctx.resume().catch(() => {});
    tick();
    return () => {
      cancelAnimationFrame(raf);
      src.disconnect();
      void ctx.close().catch(() => {});
    };
  }, [stream]);

  return (
    <span ref={barsRef} aria-hidden className={cn("inline-flex h-5 items-center gap-0.5", className)}>
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className="h-full w-1 origin-center scale-y-[0.15] rounded-full bg-current transition-transform duration-75" />
      ))}
    </span>
  );
}

function useCallTimer(live: boolean) {
  const [start, setStart] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!live) {
      setStart(null);
      return;
    }
    setStart(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [live]);
  return start === null ? null : formatCallDuration(now - start);
}

type Props = {
  mode: CallMode;
  local: MediaStream | null;
  remote: MediaStream | null;
  remoteName: string;
  remoteDetail?: string | undefined;
  remoteIcon?: "store" | "user" | undefined;
  statusText: string;
  live: boolean;
  muted: boolean;
  camOff: boolean;
  onToggleMute: () => void;
  onToggleCam: () => void;
  onEnd: () => void;
  onBuyNow?: (() => void) | undefined;
  /** Shows a speaker button when given. */
  speakerOff?: boolean | undefined;
  onToggleSpeaker?: (() => void) | undefined;
  onRemoteSound?: (() => void) | undefined;
  compact?: boolean | undefined;
  onExpand?: (() => void) | undefined;
  className?: string | undefined;
};

export function CallStage(props: Props) {
  const isVoice = props.mode === "voice";
  const remoteHasVideo = !isVoice && !!props.remote && props.remote.getVideoTracks().length > 0;
  const localHasVideo = !isVoice && !!props.local && props.local.getVideoTracks().length > 0;
  const RemoteIcon = props.remoteIcon === "user" ? User : Store;
  const timer = useCallTimer(props.live);
  const rec = useCallRecorder(props.local, props.remote, props.live);

  // Speaker button is always available; screens that don't track it themselves get a local switch.
  const [ownSpeakerOff, setOwnSpeakerOff] = useState(false);
  const p: Props = props.onToggleSpeaker
    ? props
    : { ...props, speakerOff: ownSpeakerOff, onToggleSpeaker: () => setOwnSpeakerOff((v) => !v) };

  if (isVoice && !p.compact) return <VoiceCallScreen p={p} timer={timer} rec={rec} />;

  return (
    <div className={cn("relative overflow-hidden bg-navy-deep text-primary-foreground", p.className)}>
      {p.remote && <RemoteAudio stream={p.remote} off={!!p.speakerOff} />}

      {/* Other person's face */}
      {p.remote && remoteHasVideo && <StreamVideo stream={p.remote} />}
      {!remoteHasVideo && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 pb-16 text-center">
          <span className="relative flex h-24 w-24 items-center justify-center sm:h-28 sm:w-28">
            {(!p.live || isVoice) && <span className={cn("absolute inset-0 rounded-full bg-brand/40", p.live ? "animate-pulse" : "animate-ping")} />}
            <span className="relative flex h-full w-full items-center justify-center rounded-full bg-gradient-brand shadow-brand">
              <RemoteIcon className="h-11 w-11 text-brand-foreground" />
            </span>
          </span>
          {!p.compact && (
            <div>
              <p className="font-display text-2xl font-bold">{p.live && isVoice ? p.remoteName : p.statusText}</p>
              <p className="mt-1 text-sm text-primary-foreground/70">
                {p.live && isVoice ? (p.remoteDetail ?? "Voice call") : p.remoteName}
              </p>
              {p.live && (
                <div className="mt-4 flex items-center justify-center gap-3 text-brand">
                  <SoundBars stream={p.remote} className="h-7" onSound={p.onRemoteSound} />
                  <span className="font-mono text-lg font-semibold text-primary-foreground">{timer}</span>
                  <SoundBars stream={p.remote} className="h-7" />
                </div>
              )}
            </div>
          )}
        </div>
      )}
      {remoteHasVideo && p.live && p.onRemoteSound && <SoundBars stream={p.remote} className="hidden" onSound={p.onRemoteSound} />}

      {/* Name / live badge */}
      <div className="absolute left-3 top-3 flex max-w-[65%] items-center gap-2">
        <span className={cn("flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider", p.live ? "bg-destructive text-destructive-foreground" : "bg-primary-foreground/15")}>
          {isVoice ? <Phone className="h-3 w-3" /> : <Video className="h-3 w-3" />}
          {p.live ? (timer ?? "Live") : "Calling"}
        </span>
        {rec.recording && (
          <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-navy-deep/70 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider backdrop-blur">
            <RecDot /> Rec
          </span>
        )}
        {!p.compact && remoteHasVideo && (
          <span className="flex min-w-0 items-center gap-2 rounded-full bg-navy-deep/60 px-2.5 py-1 text-xs font-semibold backdrop-blur">
            <span className="truncate">{p.remoteName}{p.remoteDetail ? ` · ${p.remoteDetail}` : ""}</span>
            <SoundBars stream={p.remote} className="h-3 shrink-0 text-brand" />
          </span>
        )}
      </div>

      {/* Self preview (video calls only) */}
      {!p.compact && !isVoice && (
        <div className="absolute right-3 top-3 aspect-[3/4] w-24 overflow-hidden rounded-xl bg-primary shadow-lift ring-2 ring-primary-foreground/70 sm:w-32">
          {p.local && localHasVideo && <StreamVideo stream={p.local} mirrored className={p.camOff ? "invisible" : ""} />}
          {(p.camOff || !localHasVideo) && (
            <div className="absolute inset-0 flex items-center justify-center"><VideoOff className="h-6 w-6 text-primary-foreground/70" /></div>
          )}
          <span className="absolute bottom-1 left-1 rounded bg-navy-deep/70 px-1.5 text-[10px] font-semibold">You</span>
        </div>
      )}

      {/* Controls */}
      <div className={cn("absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-center gap-3 bg-gradient-to-t from-navy-deep via-navy-deep/70 to-transparent px-3", p.compact ? "pb-2 pt-6" : "pb-5 pt-12 sm:gap-4")}>
        {p.compact ? (
          <>
            <RoundButton label="Open call" onClick={p.onExpand}><Maximize2 /></RoundButton>
            <RoundButton label="End call" tone="end" onClick={p.onEnd}><PhoneOff /></RoundButton>
          </>
        ) : (
          <>
            <RoundButton label={p.muted ? "Unmute microphone" : "Mute microphone"} active={p.muted} onClick={p.onToggleMute}>
              {p.muted ? <MicOff /> : <Mic />}
            </RoundButton>
            {!isVoice && (
              <RoundButton label={p.camOff ? "Turn camera on" : "Turn camera off"} active={p.camOff} onClick={p.onToggleCam} disabled={!localHasVideo}>
                {p.camOff ? <VideoOff /> : <Video />}
              </RoundButton>
            )}
            {p.onToggleSpeaker && (
              <RoundButton label={p.speakerOff ? "Turn speaker on" : "Turn speaker off"} active={p.speakerOff} onClick={p.onToggleSpeaker}>
                {p.speakerOff ? <VolumeX /> : <Volume2 />}
              </RoundButton>
            )}
            <RoundButton
              label={rec.recording ? "Stop recording" : "Record call"}
              recording={rec.recording}
              onClick={rec.toggle}
              disabled={!p.live}
            >
              <Mic />
            </RoundButton>
            <RoundButton label="End call" tone="end" onClick={p.onEnd}><PhoneOff /></RoundButton>
            {p.onBuyNow && (
              <button
                onClick={p.onBuyNow}
                className="flex h-12 items-center gap-2 rounded-full bg-gradient-brand px-5 text-sm font-bold text-brand-foreground shadow-brand transition hover:brightness-105 sm:h-14 sm:px-6"
              >
                <ShoppingBag className="h-5 w-5" /> Buy Now
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function RoundButton({ children, label, onClick, active, tone, disabled, recording }: { children: React.ReactNode; label: string; onClick?: (() => void) | undefined; active?: boolean | undefined; tone?: "end"; disabled?: boolean; recording?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={recording === undefined ? undefined : recording}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition disabled:opacity-40 sm:h-14 sm:w-14 [&_svg]:h-5 [&_svg]:w-5",
        tone === "end"
          ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
          : recording
            ? "bg-primary-foreground text-destructive ring-2 ring-destructive"
            : active
              ? "bg-primary-foreground text-primary"
              : "bg-primary-foreground/15 text-primary-foreground backdrop-blur hover:bg-primary-foreground/25",
      )}
    >
      {children}
      {recording && <RecDot className="absolute right-0.5 top-0.5" />}
    </button>
  );
}

function usePhoneClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);
  return now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(/\s?[ap]\.?m\.?$/i, "");
}

/** Smartphone-style voice call screen: big caller photo, running timer, Mute / Speaker / End call. */
function VoiceCallScreen({ p, timer, rec }: { p: Props; timer: string | null; rec: Recorder }) {
  const clock = usePhoneClock();
  const RemoteIcon = p.remoteIcon === "user" ? User : Store;

  return (
    <div className={cn("relative flex items-center justify-center overflow-hidden bg-navy-deep text-primary-foreground sm:bg-transparent sm:p-3", p.className)}>
      {p.remote && <RemoteAudio stream={p.remote} off={!!p.speakerOff} />}

      {/* The phone */}
      <div className="relative flex h-full w-full flex-col overflow-hidden bg-gradient-navy sm:max-h-[720px] sm:w-[360px] sm:rounded-[3rem] sm:border-[10px] sm:border-navy-deep sm:shadow-lift sm:ring-1 sm:ring-primary-foreground/20">
        <div aria-hidden className="pointer-events-none absolute -top-28 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-brand/25 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-primary-foreground/5 blur-3xl" />

        {/* Status bar (only inside the phone frame on bigger screens) */}
        <div className="relative hidden h-10 shrink-0 items-center justify-between px-7 pt-1 text-xs font-semibold sm:flex">
          <span className="tabular-nums">{clock}</span>
          <span aria-hidden className="absolute left-1/2 top-2 h-6 w-24 -translate-x-1/2 rounded-full bg-navy-deep" />
          <span aria-hidden className="flex items-center gap-1.5">
            <Signal className="h-3.5 w-3.5" />
            <Wifi className="h-3.5 w-3.5" />
            <BatteryFull className="h-4 w-4" />
          </span>
        </div>

        {/* Caller */}
        <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-4 px-6 pt-6 text-center sm:pt-2">
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 rounded-full bg-primary-foreground/10 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-primary-foreground/80">
              <AudioLines className="h-3.5 w-3.5 text-brand" /> HD Voice
            </span>
            {rec.recording && (
              <span className="flex items-center gap-1.5 rounded-full bg-destructive/20 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-primary-foreground">
                <RecDot /> Rec
              </span>
            )}
          </div>

          <span className="relative mt-2 flex h-24 w-24 items-center justify-center sm:h-28 sm:w-28">
            <span aria-hidden className="absolute -inset-5 rounded-full border border-brand/15" />
            <span aria-hidden className="absolute -inset-2.5 rounded-full border border-brand/30" />
            <span aria-hidden className={cn("absolute inset-0 rounded-full bg-brand/35", p.live ? "animate-pulse" : "animate-ping")} />
            <span className="relative flex h-full w-full items-center justify-center rounded-full bg-gradient-brand shadow-brand">
              <RemoteIcon className="h-11 w-11 text-brand-foreground sm:h-12 sm:w-12" />
            </span>
          </span>

          <div className="mt-3 min-w-0 max-w-full">
            <p className="truncate font-display text-[1.7rem] font-bold leading-tight">{p.remoteName}</p>
            {p.remoteDetail && <p className="mt-1 truncate text-sm text-primary-foreground/65">{p.remoteDetail}</p>}
          </div>

          <div className="flex h-8 items-center justify-center gap-3" aria-live="polite">
            {p.live ? (
              <>
                <SoundBars stream={p.remote} className="h-5 text-brand" onSound={p.onRemoteSound} />
                <span className="font-mono text-xl font-semibold tabular-nums tracking-wider">{timer}</span>
                <SoundBars stream={p.remote} className="h-5 text-brand" />
              </>
            ) : (
              <span className="text-sm font-medium text-primary-foreground/75">{p.statusText}</span>
            )}
          </div>
        </div>

        {/* Controls */}
        <div className="relative shrink-0 px-4 pb-8 pt-4 sm:pb-9">
          <div className="mx-auto flex max-w-sm items-start justify-center gap-2">
            <PhoneKey label={p.muted ? "Unmute" : "Mute"} active={p.muted} onClick={p.onToggleMute}>
              {p.muted ? <MicOff /> : <Mic />}
            </PhoneKey>
            <PhoneKey label={p.speakerOff ? "Speaker off" : "Speaker"} active={p.speakerOff} onClick={p.onToggleSpeaker}>
              {p.speakerOff ? <VolumeX /> : <Volume2 />}
            </PhoneKey>
            <PhoneKey label={rec.recording ? "Stop rec" : "Record"} recording={rec.recording} onClick={rec.toggle} disabled={!p.live}>
              <Mic />
            </PhoneKey>
            {p.onBuyNow && (
              <PhoneKey label="Buy Now" tone="brand" onClick={p.onBuyNow}>
                <ShoppingBag />
              </PhoneKey>
            )}
          </div>
          <div className="mt-6 flex flex-col items-center gap-2">
            <button
              type="button"
              aria-label="End call"
              title="End call"
              onClick={p.onEnd}
              className="flex h-16 w-16 items-center justify-center rounded-full bg-destructive text-destructive-foreground shadow-lift transition hover:bg-destructive/90 active:scale-95 sm:h-[4.5rem] sm:w-[4.5rem]"
            >
              <PhoneOff className="h-7 w-7" />
            </button>
            <span className="text-xs font-medium text-primary-foreground/70">End call</span>
          </div>
        </div>

        {/* Home indicator */}
        <span aria-hidden className="absolute bottom-2 left-1/2 hidden h-1 w-28 -translate-x-1/2 rounded-full bg-primary-foreground/40 sm:block" />
      </div>
    </div>
  );
}

function PhoneKey({ children, label, onClick, active, tone, disabled, recording }: { children: React.ReactNode; label: string; onClick?: (() => void) | undefined; active?: boolean | undefined; tone?: "brand"; disabled?: boolean; recording?: boolean }) {
  return (
    <div className="flex w-[4.25rem] flex-col items-center gap-2">
      <button
        type="button"
        aria-label={label}
        aria-pressed={tone ? undefined : !!(active || recording)}
        title={label}
        onClick={onClick}
        disabled={disabled}
        className={cn(
          "relative flex h-14 w-14 items-center justify-center rounded-full transition active:scale-95 disabled:opacity-40 [&_svg]:h-6 [&_svg]:w-6",
          tone === "brand"
            ? "bg-gradient-brand text-brand-foreground shadow-brand hover:brightness-105"
            : recording
              ? "bg-primary-foreground text-destructive ring-2 ring-destructive"
              : active
                ? "bg-primary-foreground text-primary"
                : "bg-primary-foreground/12 text-primary-foreground backdrop-blur hover:bg-primary-foreground/20",
        )}
      >
        {children}
        {recording && <RecDot className="absolute right-0.5 top-0.5" />}
      </button>
      <span className={cn("text-xs font-medium", recording ? "text-destructive-foreground" : "text-primary-foreground/80")}>{label}</span>
    </div>
  );
}
