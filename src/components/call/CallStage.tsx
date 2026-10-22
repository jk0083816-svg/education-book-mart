import { useEffect, useRef } from "react";
import { Maximize2, Mic, MicOff, PhoneOff, ShoppingBag, Store, User, Video, VideoOff } from "lucide-react";
import { cn } from "@/lib/utils";

function StreamVideo({ stream, muted, mirrored, className }: { stream: MediaStream; muted?: boolean; mirrored?: boolean; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (v && v.srcObject !== stream) {
      v.srcObject = stream;
      void v.play().catch(() => {});
    }
  }, [stream]);
  return <video ref={ref} autoPlay playsInline muted={muted} className={cn("h-full w-full object-cover", mirrored && "-scale-x-100", className)} />;
}

type Props = {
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
  compact?: boolean | undefined;
  onExpand?: (() => void) | undefined;
  className?: string | undefined;
};

export function CallStage(p: Props) {
  const remoteHasVideo = !!p.remote && p.remote.getVideoTracks().length > 0;
  const localHasVideo = !!p.local && p.local.getVideoTracks().length > 0;
  const RemoteIcon = p.remoteIcon === "user" ? User : Store;

  return (
    <div className={cn("relative overflow-hidden bg-navy-deep text-primary-foreground", p.className)}>
      {/* Other person's video */}
      {p.remote && <StreamVideo stream={p.remote} className={remoteHasVideo ? "" : "hidden"} />}
      {!remoteHasVideo && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center">
          <span className="relative flex h-24 w-24 items-center justify-center sm:h-28 sm:w-28">
            {!p.live && <span className="absolute inset-0 animate-ping rounded-full bg-brand/40" />}
            <span className="relative flex h-full w-full items-center justify-center rounded-full bg-gradient-brand shadow-brand">
              <RemoteIcon className="h-11 w-11 text-brand-foreground" />
            </span>
          </span>
          {!p.compact && (
            <div>
              <p className="font-display text-2xl font-bold">{p.statusText}</p>
              <p className="mt-1 text-sm text-primary-foreground/70">{p.remoteName}</p>
            </div>
          )}
        </div>
      )}

      {/* Name / live badge */}
      <div className="absolute left-3 top-3 flex max-w-[60%] items-center gap-2">
        <span className={cn("flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider", p.live ? "bg-destructive text-destructive-foreground" : "bg-primary-foreground/15")}>
          <span className={cn("h-1.5 w-1.5 rounded-full bg-current", p.live && "animate-pulse")} />
          {p.live ? "Live" : "Calling"}
        </span>
        {!p.compact && (
          <span className="truncate rounded-full bg-navy-deep/60 px-2.5 py-1 text-xs font-semibold backdrop-blur">
            {p.remoteName}{p.remoteDetail ? ` · ${p.remoteDetail}` : ""}
          </span>
        )}
      </div>

      {/* Self preview */}
      {!p.compact && (
        <div className="absolute right-3 top-3 aspect-[3/4] w-24 overflow-hidden rounded-xl bg-primary shadow-lift ring-2 ring-primary-foreground/70 sm:w-36">
          {p.local && localHasVideo && <StreamVideo stream={p.local} muted mirrored className={p.camOff ? "invisible" : ""} />}
          {(p.camOff || !localHasVideo) && (
            <div className="absolute inset-0 flex items-center justify-center"><VideoOff className="h-6 w-6 text-primary-foreground/70" /></div>
          )}
          <span className="absolute bottom-1 left-1 rounded bg-navy-deep/70 px-1.5 text-[10px] font-semibold">You</span>
        </div>
      )}

      {/* Controls */}
      <div className={cn("absolute inset-x-0 bottom-0 flex items-center justify-center gap-3 bg-gradient-to-t from-navy-deep via-navy-deep/70 to-transparent px-3", p.compact ? "pb-2 pt-6" : "pb-5 pt-12 sm:gap-4")}>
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
            <RoundButton label={p.camOff ? "Turn camera on" : "Turn camera off"} active={p.camOff} onClick={p.onToggleCam} disabled={!localHasVideo}>
              {p.camOff ? <VideoOff /> : <Video />}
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

function RoundButton({ children, label, onClick, active, tone, disabled }: { children: React.ReactNode; label: string; onClick?: (() => void) | undefined; active?: boolean; tone?: "end"; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition disabled:opacity-40 sm:h-14 sm:w-14 [&_svg]:h-5 [&_svg]:w-5",
        tone === "end"
          ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
          : active
            ? "bg-primary-foreground text-primary"
            : "bg-primary-foreground/15 text-primary-foreground backdrop-blur hover:bg-primary-foreground/25",
      )}
    >
      {children}
    </button>
  );
}
