import { useCallback, useEffect, useRef, useState } from "react";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, CalendarClock, MessageCircle, Phone, PhoneIncoming, PhoneOff, Video } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { CallStage } from "@/components/call/CallStage";
import { CallTestLab } from "@/components/call/CallTestLab";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { getCallMedia, sendDecline, startPeerCall, stopStream, type PeerCall } from "@/lib/peer-call";
import { useAnnounceShopOnline } from "@/lib/shop-presence";
import { displayCallStatus, isEmbeddedPage, isRinging, mediaErrorKind, mediaErrorMessage, toCallMode, type CallMode } from "@/lib/video-call-rules";
import { buildWhatsAppLink } from "@/lib/whatsapp";

type CallRow = Tables<"video_calls">;

export const adminCallsQuery = () =>
  queryOptions({
    queryKey: ["admin", "calls"],
    queryFn: async () => {
      const { data, error } = await supabase.from("video_calls").select("*").order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return data;
    },
  });

const AVAILABLE_KEY = "ebm-shop-available";
const AVAILABLE_EVENT = "ebm-availability-change";

/** Shared online/offline state for the admin, synced across every toggle on the page. */
export function useShopAvailability(): [boolean, (v: boolean) => void] {
  const [available, setState] = useState(true);
  useEffect(() => {
    const read = () => setState(window.localStorage.getItem(AVAILABLE_KEY) !== "0");
    read();
    window.addEventListener(AVAILABLE_EVENT, read);
    return () => window.removeEventListener(AVAILABLE_EVENT, read);
  }, []);
  const set = useCallback((v: boolean) => {
    window.localStorage.setItem(AVAILABLE_KEY, v ? "1" : "0");
    window.dispatchEvent(new Event(AVAILABLE_EVENT));
  }, []);
  return [available, set];
}

/** Compact Online/Offline switch for the admin header. */
export function ShopStatusToggle() {
  const [available, setAvailable] = useShopAvailability();
  return (
    <label className={`flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold ${available ? "bg-success-soft text-success" : "bg-secondary text-muted-foreground"}`}>
      <span className={`h-2 w-2 rounded-full ${available ? "bg-success" : "bg-muted-foreground"}`} />
      {available ? "Online" : "Offline"}
      <Switch checked={available} onCheckedChange={setAvailable} aria-label="Shop online status" />
    </label>
  );
}

function beep() {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
    osc.onended = () => void ctx.close();
  } catch {
    // sound is optional
  }
}

function waNumberFor(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return digits.length === 10 ? `91${digits}` : digits;
}

/** Always mounted on the dashboard: availability switch, incoming-call alert and the live call window. */
export function ShopCallDesk() {
  const qc = useQueryClient();
  const { data: calls = [] } = useQuery(adminCallsQuery());
  const [available, setAvailable] = useShopAvailability();
  const [now, setNow] = useState(() => Date.now());
  const [active, setActive] = useState<CallRow | null>(null);
  const [local, setLocal] = useState<MediaStream | null>(null);
  const [remote, setRemote] = useState<MediaStream | null>(null);
  const [live, setLive] = useState(false);
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [testMode, setTestMode] = useState<CallMode | null>(null);
  const peerRef = useRef<PeerCall | null>(null);
  const localRef = useRef<MediaStream | null>(null);
  const activeRef = useRef<CallRow | null>(null);


  useAnnounceShopOnline(available && !active && !testMode);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 3000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const channel = supabase
      .channel("admin-video-calls")
      .on("postgres_changes", { event: "*", schema: "public", table: "video_calls" }, () => {
        setNow(Date.now());
        void qc.invalidateQueries({ queryKey: ["admin", "calls"] });
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [qc]);

  const incoming = available && !active && !testMode ? calls.find((c) => isRinging(c.status, c.created_at, now)) : undefined;

  useEffect(() => {
    if (!incoming) return;
    beep();
    const t = setInterval(beep, 1800);
    return () => clearInterval(t);
  }, [incoming?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const endCall = useCallback(
    async (notifyBuyer: boolean) => {
      const c = activeRef.current;
      activeRef.current = null;
      if (notifyBuyer) peerRef.current?.hangup();
      else peerRef.current?.close();
      peerRef.current = null;
      stopStream(localRef.current);
      localRef.current = null;
      setLocal(null);
      setRemote(null);
      setLive(false);
      setMuted(false);
      setCamOff(false);
      setActive(null);
      if (c) {
        await supabase.from("video_calls").update({ status: "ended", ended_at: new Date().toISOString() }).eq("id", c.id).eq("status", "active");
        void qc.invalidateQueries({ queryKey: ["admin", "calls"] });
      }
    },
    [qc],
  );

  useEffect(() => () => void endCall(true), [endCall]);

  async function answer(c: CallRow) {
    let stream: MediaStream;
    const callMode = toCallMode(c.call_type);
    try {
      stream = await getCallMedia(callMode);
    } catch (err) {
      toast.error(mediaErrorMessage(mediaErrorKind(err), callMode, isEmbeddedPage()), { duration: 8000 });
      return;
    }
    const { data, error } = await supabase
      .from("video_calls")
      .update({ status: "active", answered_at: new Date().toISOString() })
      .eq("id", c.id)
      .eq("status", "ringing")
      .select("id");
    if (error || !data?.length) {
      stopStream(stream);
      toast.error("This caller has already hung up.");
      void qc.invalidateQueries({ queryKey: ["admin", "calls"] });
      return;
    }
    localRef.current = stream;
    activeRef.current = c;
    setLocal(stream);
    setActive(c);
    peerRef.current = startPeerCall({
      token: c.room_token,
      role: "shop",
      localStream: stream,
      handlers: {
        onRemoteStream: (s) => setRemote(new MediaStream(s.getTracks())),
        onConnected: () => setLive(true),
        onHangup: () => {
          toast(`${c.buyer_name} ended the call`);
          void endCall(false);
        },
        onFailed: () => {
          toast.error("The call connection dropped.", { description: `You can call ${c.buyer_name} back on WhatsApp.` });
          void endCall(true);
        },
      },
    });
  }

  async function decline(c: CallRow) {
    await supabase.from("video_calls").update({ status: "declined", ended_at: new Date().toISOString() }).eq("id", c.id).eq("status", "ringing");
    void qc.invalidateQueries({ queryKey: ["admin", "calls"] });
    void sendDecline(c.room_token);
  }

  const toggleAvailable = setAvailable;

  const upcoming = calls.filter((c) => c.status === "scheduled").length;

  return (
    <>
      <div className="mt-6 flex flex-col gap-4 rounded-2xl bg-card p-5 shadow-card sm:flex-row sm:items-center">
        <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${available ? "bg-success-soft" : "bg-secondary"}`}>
          <Video className={`h-6 w-6 ${available ? "text-success" : "text-muted-foreground"}`} />
        </span>
        <div className="flex-1">
          <p className="font-semibold text-primary">Live video &amp; voice calls</p>
          <p className="text-sm text-muted-foreground">
            {active
              ? `On a call with ${active.buyer_name}. Buyers see you as offline until it ends.`
              : available
                ? "Buyers see you as Online while this page is open. Keep it open to receive calls."
                : "Buyers see you as Offline and can schedule a call or message you on WhatsApp."}
            {upcoming > 0 && <span className="ml-1 font-semibold text-brand">{upcoming} scheduled {upcoming === 1 ? "request" : "requests"}.</span>}
          </p>
        </div>
        <label className="flex items-center gap-3 text-sm font-semibold">
          {available ? "Online" : "Offline"}
          <Switch checked={available} onCheckedChange={toggleAvailable} aria-label="Available for calls" />
        </label>
        <div className="flex gap-2 sm:border-l sm:pl-4">
          <Button variant="outline" size="sm" onClick={() => setTestMode("video")} disabled={!!active}><Video /> Test video call</Button>
          <Button variant="outline" size="sm" onClick={() => setTestMode("voice")} disabled={!!active}><Phone /> Test voice call</Button>
        </div>
      </div>

      {incoming && (
        <div role="alertdialog" aria-label={incoming.call_type === "voice" ? "Incoming voice call" : "Incoming video call"} className="fixed inset-x-3 bottom-3 z-[60] animate-rise rounded-2xl bg-navy-deep p-5 text-primary-foreground shadow-lift ring-2 ring-brand sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-96">
          <div className="flex items-center gap-3">
            <span className="relative flex h-12 w-12 items-center justify-center">
              <span className="absolute inset-0 animate-ping rounded-full bg-brand/50" />
              <span className="relative flex h-12 w-12 items-center justify-center rounded-full bg-gradient-brand"><PhoneIncoming className="h-6 w-6 text-brand-foreground" /></span>
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-brand">Incoming {incoming.call_type === "voice" ? "voice" : "video"} call</p>
              <p className="truncate text-lg font-bold">{incoming.buyer_name}</p>
              <p className="truncate text-sm text-primary-foreground/70">{incoming.buyer_phone}{incoming.book_title ? ` · ${incoming.book_title}` : ""}</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Button variant="outline" className="border-primary-foreground/30 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground" onClick={() => decline(incoming)}>
              <PhoneOff /> Decline
            </Button>
            <Button variant="brand" onClick={() => answer(incoming)}>{incoming.call_type === "voice" ? <Phone /> : <Video />} Answer</Button>
          </div>
        </div>
      )}

      {active && (
        <div role="dialog" aria-modal="true" aria-label={`${active.call_type === "voice" ? "Voice" : "Video"} call with ${active.buyer_name}`} className="fixed inset-0 z-[70] flex items-center justify-center bg-navy-deep/90 sm:p-4">
          <CallStage
            mode={toCallMode(active.call_type)}
            local={local}
            remote={remote}
            remoteIcon="user"
            remoteName={active.buyer_name}
            remoteDetail={active.book_title ?? active.buyer_phone}
            statusText="Connecting to buyer..."
            live={live}
            muted={muted}
            camOff={camOff}
            onToggleMute={() => {
              localRef.current?.getAudioTracks().forEach((t) => (t.enabled = muted));
              setMuted(!muted);
            }}
            onToggleCam={() => {
              localRef.current?.getVideoTracks().forEach((t) => (t.enabled = camOff));
              setCamOff(!camOff);
            }}
            onEnd={() => void endCall(true)}
            className="h-[100dvh] w-full sm:h-[min(85vh,680px)] sm:max-w-5xl sm:rounded-3xl"
          />
        </div>
      )}

      {testMode && <CallTestLab mode={testMode} onClose={() => setTestMode(null)} />}
    </>
  );
}

const STATUS_STYLE: Record<string, string> = {
  ringing: "bg-brand text-brand-foreground",
  active: "bg-success-soft text-success",
  scheduled: "bg-brand-soft text-brand",
  ended: "bg-primary-soft text-primary",
  missed: "bg-destructive/10 text-destructive",
  declined: "bg-secondary text-muted-foreground",
  cancelled: "bg-secondary text-muted-foreground",
};

const fmt = (d: string) => new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

export function CallsList() {
  const qc = useQueryClient();
  const { data: calls = [], isLoading } = useQuery(adminCallsQuery());
  const now = Date.now();

  async function markDone(id: string) {
    const { error } = await supabase.from("video_calls").update({ status: "ended", ended_at: new Date().toISOString() }).eq("id", id);
    if (error) toast.error(error.message);
    else void qc.invalidateQueries({ queryKey: ["admin", "calls"] });
  }

  if (isLoading) return null;
  if (calls.length === 0) {
    return <p className="rounded-2xl border border-dashed p-10 text-center text-muted-foreground">No calls yet. Video calls, voice calls and scheduled call requests from buyers will appear here.</p>;
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {calls.map((c) => {
        const status = displayCallStatus(c.status, c.created_at, now);
        const waText = `Hello ${c.buyer_name}, this is Education Book Mart about your video call request${c.book_title ? ` for "${c.book_title}"` : ""}.`;
        return (
          <div key={c.id} className="rounded-2xl border bg-card p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-semibold text-foreground">{c.buyer_name}</p>
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  {c.call_type === "voice" ? <Phone className="h-3 w-3" /> : <Video className="h-3 w-3" />}
                  {c.call_type === "voice" ? "Voice" : "Video"} call · requested {fmt(c.created_at)}
                </p>
              </div>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold capitalize ${STATUS_STYLE[status] ?? "bg-secondary"}`}>{status}</span>
            </div>
            <div className="mt-3 space-y-1.5 text-sm">
              {c.scheduled_for && (
                <p className="flex items-center gap-2 font-semibold text-primary"><CalendarClock className="h-4 w-4 text-brand" /> Call at {fmt(c.scheduled_for)}</p>
              )}
              {c.book_title && <p className="flex items-center gap-2 text-muted-foreground"><BookOpen className="h-4 w-4" /> {c.book_title}</p>}
              {c.note && <p className="italic text-muted-foreground">“{c.note}”</p>}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button asChild variant="whatsapp" size="sm">
                <a href={buildWhatsAppLink(waNumberFor(c.buyer_phone), waText)} target="_blank" rel="noreferrer"><MessageCircle /> WhatsApp</a>
              </Button>
              <Button asChild variant="outline" size="sm">
                <a href={`tel:${c.buyer_phone}`}><Phone /> {c.buyer_phone}</a>
              </Button>
              {(status === "scheduled" || status === "missed") && (
                <Button variant="ghost" size="sm" onClick={() => markDone(c.id)}>Mark done</Button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
