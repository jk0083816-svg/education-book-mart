import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, CheckCircle2, Loader2, MessageCircle, Phone, PhoneMissed, ShoppingBag, Video, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useCart, type CartItem } from "@/lib/cart";
import { getCallMedia, startPeerCall, stopStream, type PeerCall } from "@/lib/peer-call";
import { useShopPresence, type ShopStatus } from "@/lib/shop-presence";
import { storeBasicsQuery } from "@/lib/store.functions";
import { CALL_SLOT_HOURS, formatSlot, RING_TIMEOUT_MS, type CallMode } from "@/lib/video-call-rules";
import { cn } from "@/lib/utils";
import { buildVideoCallRequestMessage, buildWhatsAppLink } from "@/lib/whatsapp";
import { CallStage } from "./CallStage";

export type CallBook = Omit<CartItem, "quantity">;

type Phase = "idle" | "form" | "connecting" | "incall" | "ended" | "offline" | "noanswer" | "declined" | "scheduled";

type Ctx = { shopStatus: ShopStatus; openVideoCall: (book?: CallBook, mode?: CallMode) => void };
const VideoCallContext = createContext<Ctx | null>(null);

const CALLER_KEY = "ebm-caller-v1";

export function VideoCallProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const shopStatus = useShopPresence(enabled);
  const { items, add } = useCart();
  const navigate = useNavigate();
  const { data: basics } = useQuery(storeBasicsQuery());

  const [phase, setPhase] = useState<Phase>("idle");
  const [book, setBook] = useState<CallBook | null>(null);
  const [mode, setMode] = useState<CallMode>("video");
  const [minimized, setMinimized] = useState(false);
  const [local, setLocal] = useState<MediaStream | null>(null);
  const [remote, setRemote] = useState<MediaStream | null>(null);
  const [live, setLive] = useState(false);
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [caller, setCaller] = useState({ name: "", phone: "" });

  const callRef = useRef<{ id: string; token: string; peer: PeerCall } | null>(null);
  const localRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const finish = useCallback((next: Phase, dbStatus?: "cancelled" | "missed" | "ended", notifyShop = true) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    const c = callRef.current;
    callRef.current = null;
    if (c) {
      if (notifyShop) c.peer.hangup();
      else c.peer.close();
      if (dbStatus) void supabase.rpc("end_video_call", { _id: c.id, _token: c.token, _status: dbStatus });
    }
    stopStream(localRef.current);
    localRef.current = null;
    setLocal(null);
    setRemote(null);
    setLive(false);
    setMuted(false);
    setCamOff(false);
    setMinimized(false);
    setPhase(next);
  }, []);

  // Hang up if the tab is closed mid-call.
  useEffect(() => {
    const onHide = () => {
      if (callRef.current) finish("idle", "ended");
    };
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      onHide();
    };
  }, [finish]);

  const openVideoCall = useCallback(
    (b?: CallBook, m: CallMode = "video") => {
      if (callRef.current) {
        setMinimized(false);
        return;
      }
      setBook(b ?? null);
      setMode(m);
      setError(null);
      setMinimized(false);
      try {
        const saved = window.localStorage.getItem(CALLER_KEY);
        if (saved) setCaller(JSON.parse(saved) as { name: string; phone: string });
      } catch {
        // ignore
      }
      setPhase(shopStatus === "offline" ? "offline" : "form");
    },
    [shopStatus],
  );

  async function startCall(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get("name") ?? "").trim();
    const phone = String(f.get("phone") ?? "").trim();
    setCaller({ name, phone });
    window.localStorage.setItem(CALLER_KEY, JSON.stringify({ name, phone }));
    setBusy(true);
    setError(null);

    let stream: MediaStream;
    try {
      stream = await getCallMedia(mode);
    } catch {
      setBusy(false);
      setError(
        mode === "voice"
          ? "Please allow microphone access in your browser to start the voice call."
          : "Please allow camera and microphone access in your browser to start the video call.",
      );
      return;
    }

    const { data, error: rpcError } = await supabase.rpc("request_video_call", { _name: name, _phone: phone, _call_type: mode, ...(book ? { _book_id: book.id } : {}) });
    if (rpcError) {
      stopStream(stream);
      setBusy(false);
      setError(rpcError.message);
      return;
    }
    const { id, token } = data as { id: string; token: string };
    localRef.current = stream;
    setLocal(stream);
    setBusy(false);
    setPhase("connecting");

    const peer = startPeerCall({
      token,
      role: "buyer",
      localStream: stream,
      handlers: {
        onRemoteStream: (s) => setRemote(new MediaStream(s.getTracks())),
        onShopJoined: () => {
          if (timerRef.current) clearTimeout(timerRef.current);
          timerRef.current = null;
          setPhase((p) => (p === "connecting" ? "incall" : p));
        },
        onConnected: () => {
          setLive(true);
          setPhase("incall");
        },
        onHangup: () => finish("ended", undefined, false),
        onDecline: () => finish("declined", undefined, false),
        onFailed: () => {
          toast.error("The call connection dropped", { description: "Please try again or message us on WhatsApp." });
          finish("ended", "ended");
        },
      },
    });
    callRef.current = { id, token, peer };
    timerRef.current = setTimeout(() => finish("noanswer", "missed", false), RING_TIMEOUT_MS);
  }

  function toggleMute() {
    const next = !muted;
    localRef.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    setMuted(next);
  }

  function toggleCam() {
    const next = !camOff;
    localRef.current?.getVideoTracks().forEach((t) => (t.enabled = !next));
    setCamOff(next);
  }

  function buyNow() {
    if (book && !items.some((i) => i.id === book.id)) add(book, 1);
    const hasItems = !!book || items.length > 0;
    if (callRef.current) {
      setMinimized(true);
      toast.success("Your call stays open in the corner", { description: "Finish your Cash on Delivery order while you talk." });
    } else {
      setPhase("idle");
    }
    navigate({ to: hasItems ? "/checkout" : "/books" });
  }

  function close() {
    if (callRef.current) return;
    setPhase("idle");
  }

  // Escape closes the window when no call is running.
  useEffect(() => {
    if (phase === "idle") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !callRef.current) setPhase("idle");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase]);

  const value = useMemo(() => ({ shopStatus, openVideoCall }), [shopStatus, openVideoCall]);
  const wa = basics?.settings.whatsapp_number;
  const inCall = phase === "connecting" || phase === "incall";
  const canBuy = !!book || items.length > 0;

  return (
    <VideoCallContext.Provider value={value}>
      {children}
      {phase !== "idle" && (
        <div
          role="dialog"
          aria-modal={!minimized}
          aria-label={mode === "voice" ? "Voice call with the shopkeeper" : "Video call with the shopkeeper"}
          className={
            minimized
              ? "fixed bottom-4 right-4 z-[60] w-44 overflow-hidden rounded-2xl shadow-lift ring-2 ring-brand sm:w-60"
              : "fixed inset-0 z-[60] flex items-end justify-center bg-navy-deep/80 backdrop-blur-sm sm:items-center sm:p-4"
          }
          onClick={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          {inCall ? (
            <CallStage
              mode={mode}
              local={local}
              remote={remote}
              remoteName="Education Book Mart"
              remoteDetail={book?.title}
              statusText={phase === "connecting" ? "Connecting to Shopkeeper..." : mode === "voice" ? "Starting voice call..." : "Starting video..."}
              live={live}
              muted={muted}
              camOff={camOff}
              onToggleMute={toggleMute}
              onToggleCam={toggleCam}
              onEnd={() => finish("ended", phase === "connecting" ? "cancelled" : "ended")}
              onBuyNow={phase === "incall" ? buyNow : undefined}
              compact={minimized}
              onExpand={() => setMinimized(false)}
              className={minimized ? "aspect-[3/4]" : "h-[100dvh] w-full sm:h-[min(80vh,640px)] sm:max-w-4xl sm:rounded-3xl"}
            />
          ) : (
            <div className="relative max-h-[92dvh] w-full max-w-lg animate-rise overflow-y-auto rounded-t-3xl bg-card p-6 shadow-lift sm:rounded-3xl sm:p-8">
              <button onClick={close} className="absolute right-4 top-4 rounded-full p-2 text-muted-foreground hover:bg-secondary" aria-label="Close">
                <X className="h-5 w-5" />
              </button>

              {phase === "form" && (
                <form onSubmit={startCall}>
                  <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-brand shadow-brand">
                    {mode === "voice" ? <Phone className="h-7 w-7 text-brand-foreground" /> : <Video className="h-7 w-7 text-brand-foreground" />}
                  </span>
                  <h2 className="mt-4 text-2xl font-bold text-primary">Talk to the Shopkeeper</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {mode === "voice"
                      ? "Ask about the book on a voice call before you buy. Free, right here in your browser."
                      : "See the book live on a video call before you buy. Free, right here in your browser."}
                  </p>
                  <div role="radiogroup" aria-label="Call type" className="mt-5 grid grid-cols-2 gap-2 rounded-2xl bg-secondary p-1.5">
                    {([
                      { value: "video", label: "Video call", hint: "Face + voice", Icon: Video },
                      { value: "voice", label: "Voice call", hint: "Voice only", Icon: Phone },
                    ] as const).map((o) => (
                      <button
                        key={o.value}
                        type="button"
                        role="radio"
                        aria-checked={mode === o.value}
                        onClick={() => setMode(o.value)}
                        className={cn(
                          "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition",
                          mode === o.value ? "bg-card shadow-card ring-2 ring-brand" : "text-muted-foreground hover:bg-card/60",
                        )}
                      >
                        <o.Icon className={cn("h-5 w-5 shrink-0", mode === o.value ? "text-brand" : "")} />
                        <span>
                          <span className="block text-sm font-semibold text-foreground">{o.label}</span>
                          <span className="block text-xs text-muted-foreground">{o.hint}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                  {book && <BookChip title={book.title} />}
                  <div className="mt-5 grid gap-4">
                    <div>
                      <Label htmlFor="vc-name">Your name</Label>
                      <Input id="vc-name" name="name" required minLength={2} maxLength={100} defaultValue={caller.name} autoComplete="name" className="mt-1.5 h-11" />
                    </div>
                    <div>
                      <Label htmlFor="vc-phone">Mobile number</Label>
                      <Input id="vc-phone" name="phone" type="tel" required inputMode="tel" pattern="[0-9+ \-]{10,15}" defaultValue={caller.phone} autoComplete="tel" placeholder="98765 43210" className="mt-1.5 h-11" />
                    </div>
                  </div>
                  {error && <p className="mt-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
                  <Button type="submit" variant="brand" size="lg" className="mt-6 w-full" disabled={busy}>
                    {busy ? <Loader2 className="animate-spin" /> : mode === "voice" ? <Phone /> : <Video />} {mode === "voice" ? "Start voice call" : "Start video call"}
                  </Button>
                  <p className="mt-3 text-center text-xs text-muted-foreground">
                    {mode === "voice" ? "Your browser will ask to use your microphone." : "Your browser will ask to use your camera and microphone."}
                  </p>
                  <p className="mt-1 text-center text-xs">
                    <a href={`/call-test${mode === "voice" ? "?mode=voice" : ""}`} target="_blank" rel="noreferrer" className="font-semibold text-brand underline-offset-2 hover:underline">
                      Test your {mode === "voice" ? "microphone and speaker" : "camera and sound"} first
                    </a>
                  </p>
                </form>
              )}

              {(phase === "offline" || phase === "noanswer" || phase === "declined") && (
                <OfflineOptions
                  reason={phase}
                  book={book}
                  waNumber={wa}
                  caller={caller}
                  onScheduled={(c) => {
                    setCaller(c);
                    window.localStorage.setItem(CALLER_KEY, JSON.stringify(c));
                    setPhase("scheduled");
                  }}
                />
              )}

              {phase === "scheduled" && (
                <div className="py-4 text-center">
                  <CheckCircle2 className="mx-auto h-14 w-14 text-success" />
                  <h2 className="mt-4 text-2xl font-bold text-primary">Call request sent</h2>
                  <p className="mt-2 text-sm text-muted-foreground">The shopkeeper will video call you on WhatsApp at your chosen time.</p>
                  <Button variant="outline" size="lg" className="mt-6 w-full" onClick={close}>Done</Button>
                </div>
              )}

              {phase === "ended" && (
                <div className="py-4 text-center">
                  <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary-soft">{mode === "voice" ? <Phone className="h-7 w-7 text-primary" /> : <Video className="h-7 w-7 text-primary" />}</span>
                  <h2 className="mt-4 text-2xl font-bold text-primary">Call ended</h2>
                  <p className="mt-2 text-sm text-muted-foreground">Thanks for talking to us! Ready to order? Pay with Cash on Delivery.</p>
                  <div className="mt-6 grid gap-3">
                    {canBuy && <Button variant="brand" size="lg" onClick={buyNow}><ShoppingBag /> Buy Now</Button>}
                    <Button variant="outline" size="lg" onClick={close}>Close</Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </VideoCallContext.Provider>
  );
}

function BookChip({ title }: { title: string }) {
  return (
    <p className="mt-4 rounded-xl bg-secondary px-3 py-2 text-sm">
      <span className="text-muted-foreground">About: </span>
      <span className="font-semibold text-foreground">{title}</span>
    </p>
  );
}

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function OfflineOptions({
  reason,
  book,
  waNumber,
  caller,
  onScheduled,
}: {
  reason: "offline" | "noanswer" | "declined";
  book: CallBook | null;
  waNumber?: string | undefined;
  caller: { name: string; phone: string };
  onScheduled: (c: { name: string; phone: string }) => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const heading =
    reason === "offline" ? "The shopkeeper is offline right now" : reason === "declined" ? "The shopkeeper is busy right now" : "The shopkeeper couldn't pick up";

  async function schedule(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get("name") ?? "").trim();
    const phone = String(f.get("phone") ?? "").trim();
    const date = String(f.get("date") ?? "");
    const hour = Number(f.get("hour") ?? 10);
    const when = new Date(`${date}T${String(hour).padStart(2, "0")}:00:00`);
    if (Number.isNaN(when.getTime()) || when.getTime() < Date.now()) {
      setError("Please pick a time later than now.");
      return;
    }
    setBusy(true);
    setError(null);
    const { error: rpcError } = await supabase.rpc("schedule_video_call", {
      _name: name,
      _phone: phone,
      _when: when.toISOString(),
      _note: String(f.get("note") ?? ""),
      ...(book ? { _book_id: book.id } : {}),
    });
    setBusy(false);
    if (rpcError) setError(rpcError.message);
    else onScheduled({ name, phone });
  }

  return (
    <div>
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary">
        <PhoneMissed className="h-7 w-7 text-muted-foreground" />
      </span>
      <h2 className="mt-4 text-2xl font-bold text-primary">{heading}</h2>
      <p className="mt-1 text-sm text-muted-foreground">Choose a time for a video call, or ask us on WhatsApp.</p>
      {book && <BookChip title={book.title} />}

      {!showForm ? (
        <div className="mt-6 grid gap-3">
          <Button variant="brand" size="lg" onClick={() => setShowForm(true)}><CalendarClock /> Schedule a Call</Button>
          {waNumber && (
            <Button asChild variant="whatsapp" size="lg">
              <a href={buildWhatsAppLink(waNumber, buildVideoCallRequestMessage(book?.title))} target="_blank" rel="noreferrer">
                <MessageCircle /> Send WhatsApp Video Call Request
              </a>
            </Button>
          )}
        </div>
      ) : (
        <form onSubmit={schedule} className="mt-5 grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="sc-name">Your name</Label>
              <Input id="sc-name" name="name" required minLength={2} maxLength={100} defaultValue={caller.name} autoComplete="name" className="mt-1.5 h-11" />
            </div>
            <div>
              <Label htmlFor="sc-phone">WhatsApp number</Label>
              <Input id="sc-phone" name="phone" type="tel" required inputMode="tel" pattern="[0-9+ \-]{10,15}" defaultValue={caller.phone} autoComplete="tel" className="mt-1.5 h-11" />
            </div>
            <div>
              <Label htmlFor="sc-date">Day</Label>
              <Input id="sc-date" name="date" type="date" required min={todayISO()} defaultValue={todayISO()} className="mt-1.5 h-11" />
            </div>
            <div>
              <Label htmlFor="sc-hour">Time</Label>
              <select id="sc-hour" name="hour" defaultValue="17" className="mt-1.5 h-11 w-full rounded-md border border-input bg-background px-3 text-sm">
                {CALL_SLOT_HOURS.map((h) => <option key={h} value={h}>{formatSlot(h)}</option>)}
              </select>
            </div>
          </div>
          <div>
            <Label htmlFor="sc-note">What would you like to see? (optional)</Label>
            <Textarea id="sc-note" name="note" maxLength={500} rows={2} placeholder="e.g. inside pages, print quality" className="mt-1.5" />
          </div>
          {error && <p className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Button type="button" variant="outline" size="lg" onClick={() => setShowForm(false)}>Back</Button>
            <Button type="submit" variant="brand" size="lg" disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <CalendarClock />} Request call
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

export function useVideoCall() {
  const ctx = useContext(VideoCallContext);
  if (!ctx) throw new Error("useVideoCall must be used inside VideoCallProvider");
  return ctx;
}
