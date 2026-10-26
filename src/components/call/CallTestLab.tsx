import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Circle, ExternalLink, FlaskConical, Headphones, Loader2, Mic, Phone, PhoneIncoming, PhoneOff, RotateCcw, Video, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createLocalTransportPair, getCallMedia, startPeerCall, stopStream, type PeerCall, type SignalTransport } from "@/lib/peer-call";
import { createSimulatedStream } from "@/lib/simulated-media";
import { isEmbeddedPage, mediaErrorKind, mediaErrorMessage, type CallMode } from "@/lib/video-call-rules";
import { cn } from "@/lib/utils";
import { CallStage } from "./CallStage";

type Stage = "starting" | "ringing" | "incall" | "ended" | "declined" | "error";
type Checks = { connected: boolean; buyerVideo: boolean; shopVideo: boolean; buyerSound: boolean; shopSound: boolean };
const NO_CHECKS: Checks = { connected: false, buyerVideo: false, shopVideo: false, buyerSound: false, shopSound: false };

/**
 * On-screen call test: the buyer's screen and the shopkeeper's screen side by side,
 * connected by a real call. Uses this device's camera and microphone, or a
 * simulated pair when the browser can't or won't share them.
 */
export function CallTestLab({ mode: initialMode, onClose }: { mode: CallMode; onClose: () => void }) {
  const [mode, setMode] = useState(initialMode);
  const [sim, setSim] = useState(false);
  const [run, setRun] = useState(0);
  return (
    <div role="dialog" aria-modal="true" aria-label="Call test" className="fixed inset-0 z-[80] overflow-y-auto bg-navy-deep text-primary-foreground">
      <TestRun
        key={run}
        mode={mode}
        simulated={sim}
        onFellBack={() => setSim(true)}
        onClose={onClose}
        onRestart={(m, s) => {
          setMode(m);
          if (s !== undefined) setSim(s);
          setRun((r) => r + 1);
        }}
      />
    </div>
  );
}

type Fallback = { reason: string } | null;

function TestRun({
  mode,
  simulated,
  onFellBack,
  onClose,
  onRestart,
}: {
  mode: CallMode;
  simulated: boolean;
  onFellBack: () => void;
  onClose: () => void;
  onRestart: (m: CallMode, sim?: boolean) => void;
}) {
  const [stage, setStage] = useState<Stage>("starting");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [usingSim, setUsingSim] = useState(simulated);
  const [fallback, setFallback] = useState<Fallback>(null);
  const [checks, setChecks] = useState<Checks>(NO_CHECKS);
  const embedded = isEmbeddedPage();

  const [buyerLocal, setBuyerLocal] = useState<MediaStream | null>(null);
  const [buyerRemote, setBuyerRemote] = useState<MediaStream | null>(null);
  const [shopLocal, setShopLocal] = useState<MediaStream | null>(null);
  const [shopRemote, setShopRemote] = useState<MediaStream | null>(null);
  const [live, setLive] = useState(false);
  const [buyerMuted, setBuyerMuted] = useState(false);
  const [shopMuted, setShopMuted] = useState(false);
  const [buyerCamOff, setBuyerCamOff] = useState(false);
  const [shopCamOff, setShopCamOff] = useState(false);
  const [buyerSpeakerOff, setBuyerSpeakerOff] = useState(false);
  const [shopSpeakerOff, setShopSpeakerOff] = useState(true);

  const buyerPeer = useRef<PeerCall | null>(null);
  const shopPeer = useRef<PeerCall | null>(null);
  const shopTransport = useRef<SignalTransport | null>(null);
  const streams = useRef<MediaStream[]>([]);
  const simRef = useRef(simulated);
  const connectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mark = (k: keyof Checks) => setChecks((c) => (c[k] ? c : { ...c, [k]: true }));

  const stopAll = useCallback(() => {
    if (connectTimer.current) clearTimeout(connectTimer.current);
    connectTimer.current = null;
    buyerPeer.current?.close();
    shopPeer.current?.close();
    shopTransport.current?.close();
    buyerPeer.current = null;
    shopPeer.current = null;
    streams.current.forEach(stopStream);
    streams.current = [];
    setLive(false);
    setBuyerRemote(null);
    setShopRemote(null);
  }, []);

  // Buyer places the call as soon as the test opens.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      let stream: MediaStream | null = null;
      if (!simRef.current) {
        try {
          stream = await getCallMedia(mode);
        } catch (e) {
          if (cancelled) return;
          // Don't block the test: explain the problem and carry on with a simulated camera and microphone.
          setFallback({ reason: mediaErrorMessage(mediaErrorKind(e), mode, embedded) });
          simRef.current = true;
          setUsingSim(true);
          onFellBack();
        }
      }
      if (!stream) {
        try {
          stream = createSimulatedStream(mode, "buyer");
        } catch {
          if (!cancelled) {
            setError("This browser can't run a test call. Please use the latest Chrome, Edge, Firefox or Safari.");
            setStage("error");
          }
          return;
        }
      }
      if (cancelled) return stopStream(stream);
      if (!simRef.current && mode === "video" && stream.getVideoTracks().length === 0) setNotice("No camera found on this device, so only sound is being tested.");
      streams.current.push(stream);
      setBuyerLocal(stream);

      const [buyerSide, shopSide] = createLocalTransportPair();
      shopTransport.current = shopSide;
      buyerPeer.current = startPeerCall({
        transport: buyerSide,
        role: "buyer",
        localStream: stream,
        handlers: {
          onRemoteStream: (s) => {
            setBuyerRemote(new MediaStream(s.getTracks()));
            if (s.getVideoTracks().length > 0) mark("buyerVideo");
          },
          onConnected: () => {
            if (connectTimer.current) clearTimeout(connectTimer.current);
            connectTimer.current = null;
            setLive(true);
            mark("connected");
          },
          onHangup: () => {
            stopAll();
            setStage("ended");
          },
          onDecline: () => {
            stopAll();
            setStage("declined");
          },
          onFailed: () => {
            stopAll();
            setError("The call could not connect on this device. Check your internet connection, then test again.");
            setStage("error");
          },
        },
      });
      setStage("ringing");
    })();
    return () => {
      cancelled = true;
      stopAll();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, stopAll]);

  function answer() {
    if (!buyerLocal || !shopTransport.current) return;
    let stream: MediaStream;
    try {
      // Simulated test: the shopkeeper gets their own pretend face and voice.
      stream = usingSim ? createSimulatedStream(mode, "shop") : buyerLocal.clone();
    } catch {
      stream = buyerLocal.clone();
    }
    streams.current.push(stream);
    setShopLocal(stream);
    setStage("incall");
    connectTimer.current = setTimeout(() => {
      stopAll();
      setError("The call took too long to connect on this device. Check your internet connection, then test again.");
      setStage("error");
    }, 20_000);
    shopPeer.current = startPeerCall({
      transport: shopTransport.current,
      role: "shop",
      localStream: stream,
      handlers: {
        onRemoteStream: (s) => {
          setShopRemote(new MediaStream(s.getTracks()));
          if (s.getVideoTracks().length > 0) mark("shopVideo");
        },
        onHangup: () => {
          stopAll();
          setStage("ended");
        },
      },
    });
  }

  function decline() {
    shopTransport.current?.send({ kind: "decline" });
  }

  function endFrom(side: "buyer" | "shop") {
    const peer = side === "buyer" ? buyerPeer.current : shopPeer.current;
    if (peer) peer.hangup();
    else {
      stopAll();
      setStage("ended");
    }
  }

  const toggle = (stream: MediaStream | null, kind: "audio" | "video", off: boolean) =>
    (kind === "audio" ? stream?.getAudioTracks() : stream?.getVideoTracks())?.forEach((t) => (t.enabled = !off));

  const isVoice = mode === "voice";
  const finished = stage === "ended" || stage === "declined" || stage === "error";
  const ModeIcon = isVoice ? Phone : Video;

  const list: { key: keyof Checks; label: string }[] = [
    { key: "connected", label: "Call connected" },
    ...(!isVoice
      ? ([
          { key: "buyerVideo", label: "Buyer sees shopkeeper's face" },
          { key: "shopVideo", label: "Shopkeeper sees buyer's face" },
        ] as const)
      : []),
    { key: "buyerSound", label: "Buyer hears shopkeeper" },
    { key: "shopSound", label: "Shopkeeper hears buyer" },
  ];

  const stageClass = isVoice
    ? "h-[min(85dvh,680px)] min-h-[460px] w-full rounded-2xl"
    : "h-[46dvh] min-h-[300px] w-full rounded-2xl lg:h-[62vh]";

  return (
    <div className="mx-auto flex min-h-full max-w-7xl flex-col px-4 py-5 sm:py-6">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-brand shadow-brand">
          <ModeIcon className="h-5 w-5 text-brand-foreground" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-2xl font-bold">Test {isVoice ? "voice" : "video"} call</h2>
          <p className="text-sm text-primary-foreground/70">
            {usingSim
              ? `Both sides of a real call on one screen, using a pretend ${isVoice ? "microphone" : "camera and microphone"}. You'll hear a soft hum and see the orange sound bars move.`
              : `Both sides of a real call on one screen, using this device's ${isVoice ? "microphone" : "camera and microphone"}. Speak and watch the orange sound bars move.`}
          </p>
        </div>
        <button onClick={onClose} aria-label="Close test" className="rounded-full p-2 text-primary-foreground/70 hover:bg-primary-foreground/10">
          <X className="h-6 w-6" />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label="Test type" className="inline-flex rounded-full bg-primary-foreground/10 p-1">
          {(["video", "voice"] as const).map((m) => (
            <button
              key={m}
              role="radio"
              aria-checked={mode === m}
              onClick={() => mode !== m && onRestart(m)}
              className={cn("flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition", mode === m ? "bg-brand text-brand-foreground" : "text-primary-foreground/80 hover:text-primary-foreground")}
            >
              {m === "voice" ? <Phone className="h-4 w-4" /> : <Video className="h-4 w-4" />}
              {m === "voice" ? "Voice call" : "Video call"}
            </button>
          ))}
        </div>
        <div role="radiogroup" aria-label="Devices to use" className="inline-flex rounded-full bg-primary-foreground/10 p-1">
          {([false, true] as const).map((s) => (
            <button
              key={String(s)}
              role="radio"
              aria-checked={usingSim === s}
              onClick={() => usingSim !== s && onRestart(mode, s)}
              className={cn("flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition", usingSim === s ? "bg-primary-foreground text-primary" : "text-primary-foreground/80 hover:text-primary-foreground")}
            >
              {s ? <FlaskConical className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              {s ? "Simulation" : "My devices"}
            </button>
          ))}
        </div>
        <p className="flex items-center gap-1.5 text-xs text-primary-foreground/60">
          <Headphones className="h-4 w-4" /> Headphones give the clearest test. The shopkeeper's speaker starts off so you don't hear yourself twice.
        </p>
      </div>

      {fallback && (
        <div role="status" className="mt-3 flex flex-col gap-3 rounded-xl bg-brand/15 px-4 py-3 text-sm sm:flex-row sm:items-center">
          <FlaskConical className="hidden h-5 w-5 shrink-0 text-brand sm:block" />
          <p className="flex-1">
            <span className="font-semibold text-brand">Running in simulation mode.</span> {fallback.reason}
          </p>
          <div className="flex shrink-0 flex-wrap gap-2">
            {embedded && (
              <Button asChild size="sm" variant="brand">
                <a href={`/call-test${isVoice ? "?mode=voice" : ""}`} target="_blank" rel="noreferrer"><ExternalLink /> Open in new tab</a>
              </Button>
            )}
            <Button size="sm" variant="outline" className="border-primary-foreground/30 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground" onClick={() => onRestart(mode, false)}>
              <RotateCcw /> Try my devices again
            </Button>
          </div>
        </div>
      )}

      {notice && <p className="mt-3 rounded-lg bg-brand/15 px-3 py-2 text-sm text-brand">{notice}</p>}

      {finished ? (
        <div className="mx-auto mt-10 w-full max-w-md rounded-3xl bg-card p-6 text-center text-card-foreground shadow-lift sm:p-8">
          <h3 className="text-2xl font-bold text-primary">
            {stage === "error" ? "Test couldn't run" : stage === "declined" ? "Call declined" : "Test call ended"}
          </h3>
          <p className="mt-2 text-sm text-muted-foreground">
            {stage === "error" ? error : stage === "declined" ? "The buyer saw the \"shopkeeper is busy\" screen." : usingSim ? "Here's what worked (simulated camera and microphone):" : "Here's what worked:"}
          </p>
          {stage === "ended" && <Checklist list={list} checks={checks} tone="light" className="mt-4 text-left" />}
          <div className="mt-6 grid gap-3">
            <Button variant="brand" size="lg" onClick={() => onRestart(mode)}><RotateCcw /> Test again</Button>
            <Button variant="outline" size="lg" onClick={() => onRestart(isVoice ? "video" : "voice")}>
              {isVoice ? <Video /> : <Phone />} Test {isVoice ? "video" : "voice"} call instead
            </Button>
            <Button variant="outline" size="lg" onClick={() => onRestart(mode, !usingSim)}>
              {usingSim ? <Mic /> : <FlaskConical />} {usingSim ? "Test with my devices" : "Run a simulation instead"}
            </Button>
            <Button variant="ghost" size="lg" onClick={onClose}>Close</Button>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-4 grid flex-1 gap-4 lg:grid-cols-2">
            <Panel label="Buyer's screen">
              <CallStage
                mode={mode}
                local={buyerLocal}
                remote={buyerRemote}
                remoteName="Education Book Mart"
                remoteDetail="Test call"
                statusText={stage === "starting" ? "Starting..." : "Connecting to Shopkeeper..."}
                live={live && stage === "incall"}
                muted={buyerMuted}
                camOff={buyerCamOff}
                onToggleMute={() => {
                  toggle(buyerLocal, "audio", !buyerMuted);
                  setBuyerMuted(!buyerMuted);
                }}
                onToggleCam={() => {
                  toggle(buyerLocal, "video", !buyerCamOff);
                  setBuyerCamOff(!buyerCamOff);
                }}
                speakerOff={buyerSpeakerOff}
                onToggleSpeaker={() => setBuyerSpeakerOff((v) => !v)}
                onRemoteSound={() => mark("buyerSound")}
                onEnd={() => endFrom("buyer")}
                className={stageClass}
              />
            </Panel>

            <Panel label="Shopkeeper's screen">
              {stage === "incall" ? (
                <CallStage
                  mode={mode}
                  local={shopLocal}
                  remote={shopRemote}
                  remoteIcon="user"
                  remoteName="Test Buyer"
                  remoteDetail="Test call"
                  statusText="Connecting to buyer..."
                  live={live}
                  muted={shopMuted}
                  camOff={shopCamOff}
                  onToggleMute={() => {
                    toggle(shopLocal, "audio", !shopMuted);
                    setShopMuted(!shopMuted);
                  }}
                  onToggleCam={() => {
                    toggle(shopLocal, "video", !shopCamOff);
                    setShopCamOff(!shopCamOff);
                  }}
                  speakerOff={shopSpeakerOff}
                  onToggleSpeaker={() => setShopSpeakerOff((v) => !v)}
                  onRemoteSound={() => mark("shopSound")}
                  onEnd={() => endFrom("shop")}
                  className={stageClass}
                />
              ) : (
                <div className={cn(stageClass, "flex items-center justify-center bg-primary/40 p-4")}>
                  {stage === "starting" ? (
                    <Loader2 className="h-8 w-8 animate-spin text-brand" />
                  ) : (
                    <div className="w-full max-w-sm rounded-2xl bg-navy-deep p-5 shadow-lift ring-2 ring-brand">
                      <div className="flex items-center gap-3">
                        <span className="relative flex h-12 w-12 items-center justify-center">
                          <span className="absolute inset-0 animate-ping rounded-full bg-brand/50" />
                          <span className="relative flex h-12 w-12 items-center justify-center rounded-full bg-gradient-brand"><PhoneIncoming className="h-6 w-6 text-brand-foreground" /></span>
                        </span>
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wider text-brand">Incoming {isVoice ? "voice" : "video"} call</p>
                          <p className="text-lg font-bold">Test Buyer</p>
                        </div>
                      </div>
                      <div className="mt-4 grid grid-cols-2 gap-3">
                        <Button variant="outline" className="border-primary-foreground/30 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground" onClick={decline}>
                          <PhoneOff /> Decline
                        </Button>
                        <Button variant="brand" onClick={answer}><ModeIcon /> Answer</Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </Panel>
          </div>

          <Checklist list={list} checks={checks} tone="dark" className="mt-4 rounded-2xl bg-primary-foreground/5 p-4 sm:flex sm:flex-wrap sm:gap-x-6" />
        </>
      )}
    </div>
  );
}

function Panel({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section>
      <p className="mb-2 text-xs font-bold uppercase tracking-wider text-brand">{label}</p>
      {children}
    </section>
  );
}

function Checklist({ list, checks, tone, className }: { list: { key: keyof Checks; label: string }[]; checks: Checks; tone: "dark" | "light"; className?: string }) {
  return (
    <ul className={cn("grid gap-2 text-sm", className)}>
      {list.map((i) => (
        <li key={i.key} className="flex items-center gap-2">
          {checks[i.key] ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-success" />
          ) : (
            <Circle className={cn("h-5 w-5 shrink-0", tone === "dark" ? "text-primary-foreground/30" : "text-muted-foreground/50")} />
          )}
          <span className={checks[i.key] ? "font-semibold" : tone === "dark" ? "text-primary-foreground/60" : "text-muted-foreground"}>{i.label}</span>
        </li>
      ))}
    </ul>
  );
}
