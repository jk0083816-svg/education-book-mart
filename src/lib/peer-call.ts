import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { callChannelName, callMediaConstraints, type CallMode } from "./video-call-rules";

/**
 * One-to-one WebRTC call. Signalling messages travel over a transport:
 *  - real calls use a Realtime broadcast channel named after the call's secret room token
 *  - the on-screen test uses an in-page transport so both sides run on one screen
 * Flow:
 *  - shop (callee) joins after answering and repeats "ready" until it gets an offer
 *  - buyer (caller) answers each "ready" with a fresh offer tagged with an id
 *  - stale answers / ICE for old offers are ignored
 */
export type Signal =
  | { kind: "ready" }
  | { kind: "offer"; oid: string; sdp: RTCSessionDescriptionInit }
  | { kind: "answer"; oid: string; sdp: RTCSessionDescriptionInit }
  | { kind: "ice"; oid: string; candidate: RTCIceCandidateInit }
  | { kind: "hangup" }
  | { kind: "decline" };

export type SignalTransport = {
  send: (msg: Signal) => void;
  /** Start listening. `onReady` fires once messages can be sent. */
  start: (onSignal: (msg: Signal) => void, onReady: () => void) => void;
  close: () => void;
};

const ICE_SERVERS: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
];

export function createRealtimeTransport(token: string): SignalTransport {
  const channel: RealtimeChannel = supabase.channel(callChannelName(token), {
    config: { broadcast: { self: false, ack: false } },
  });
  return {
    send(msg) {
      void channel.send({ type: "broadcast", event: "signal", payload: msg });
    },
    start(onSignal, onReady) {
      channel.on("broadcast", { event: "signal" }, ({ payload }) => onSignal(payload as Signal));
      channel.subscribe((status) => {
        if (status === "SUBSCRIBED") onReady();
      });
    },
    close() {
      void supabase.removeChannel(channel);
    },
  };
}

/** Two linked transports for running buyer and shop on the same screen. */
export function createLocalTransportPair(): [SignalTransport, SignalTransport] {
  type Side = { handler: ((m: Signal) => void) | null; queue: Signal[]; closed: boolean };
  const sides: [Side, Side] = [
    { handler: null, queue: [], closed: false },
    { handler: null, queue: [], closed: false },
  ];
  const make = (me: 0 | 1): SignalTransport => {
    const other = sides[me === 0 ? 1 : 0];
    return {
      send(msg) {
        if (sides[me].closed || other.closed) return;
        const copy = JSON.parse(JSON.stringify(msg)) as Signal;
        setTimeout(() => {
          if (other.closed) return;
          if (other.handler) other.handler(copy);
          else other.queue.push(copy);
        }, 0);
      },
      start(onSignal, onReady) {
        const side = sides[me];
        side.handler = onSignal;
        const queued = side.queue;
        side.queue = [];
        setTimeout(() => {
          queued.forEach(onSignal);
          onReady();
        }, 0);
      },
      close() {
        sides[me].closed = true;
        sides[me].handler = null;
      },
    };
  };
  return [make(0), make(1)];
}

export type PeerCallHandlers = {
  onRemoteStream: (s: MediaStream) => void;
  onConnected?: () => void;
  onShopJoined?: () => void;
  onHangup?: () => void;
  onDecline?: () => void;
  onFailed?: () => void;
};

export type PeerCall = { hangup: () => void; close: () => void };

export async function getCallMedia(mode: CallMode = "video"): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser can't make calls.");
  try {
    return await navigator.mediaDevices.getUserMedia(callMediaConstraints(mode));
  } catch (e) {
    if (mode === "voice") throw e;
    // No camera? Fall back to voice only.
    try {
      return await navigator.mediaDevices.getUserMedia(callMediaConstraints("voice"));
    } catch {
      throw e;
    }
  }
}

export function stopStream(s: MediaStream | null | undefined) {
  s?.getTracks().forEach((t) => t.stop());
}

export function startPeerCall(opts: {
  token?: string;
  transport?: SignalTransport;
  role: "buyer" | "shop";
  localStream: MediaStream;
  handlers: PeerCallHandlers;
}): PeerCall {
  const { role, localStream, handlers } = opts;
  const transport = opts.transport ?? createRealtimeTransport(opts.token ?? "");
  let pc: RTCPeerConnection | null = null;
  let currentOid = "";
  let pendingIce: RTCIceCandidateInit[] = [];
  let readyTimer: ReturnType<typeof setInterval> | null = null;
  let closed = false;
  let connectedOnce = false;

  const send = (msg: Signal) => transport.send(msg);

  function newPeer(oid: string) {
    pc?.close();
    currentOid = oid;
    pendingIce = [];
    const p = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    localStream.getTracks().forEach((t) => p.addTrack(t, localStream));
    p.onicecandidate = (e) => {
      if (e.candidate) send({ kind: "ice", oid, candidate: e.candidate.toJSON() });
    };
    p.ontrack = (e) => {
      const stream = e.streams[0] ?? new MediaStream([e.track]);
      handlers.onRemoteStream(stream);
    };
    p.onconnectionstatechange = () => {
      if (p !== pc) return;
      if (p.connectionState === "connected") {
        connectedOnce = true;
        handlers.onConnected?.();
      } else if (p.connectionState === "failed") {
        handlers.onFailed?.();
      }
    };
    pc = p;
    return p;
  }

  async function flushIce() {
    if (!pc) return;
    const list = pendingIce;
    pendingIce = [];
    for (const c of list) await pc.addIceCandidate(c).catch(() => {});
  }

  async function onSignal(msg: Signal) {
    if (closed) return;
    try {
      if (msg.kind === "hangup") return handlers.onHangup?.();
      if (msg.kind === "decline") return handlers.onDecline?.();

      if (role === "buyer") {
        if (msg.kind === "ready") {
          if (connectedOnce && pc?.connectionState === "connected") return;
          handlers.onShopJoined?.();
          const oid = Math.random().toString(36).slice(2);
          const p = newPeer(oid);
          const offer = await p.createOffer();
          await p.setLocalDescription(offer);
          send({ kind: "offer", oid, sdp: offer });
        } else if (msg.kind === "answer" && msg.oid === currentOid && pc && !pc.remoteDescription) {
          await pc.setRemoteDescription(msg.sdp);
          await flushIce();
        }
      } else if (msg.kind === "offer") {
        if (readyTimer) clearInterval(readyTimer);
        readyTimer = null;
        const p = newPeer(msg.oid);
        await p.setRemoteDescription(msg.sdp);
        const answer = await p.createAnswer();
        await p.setLocalDescription(answer);
        send({ kind: "answer", oid: msg.oid, sdp: answer });
        await flushIce();
      }

      if (msg.kind === "ice" && msg.oid === currentOid) {
        if (pc?.remoteDescription) await pc.addIceCandidate(msg.candidate).catch(() => {});
        else pendingIce.push(msg.candidate);
      }
    } catch (err) {
      console.error("Call signalling error", err);
    }
  }

  transport.start(
    (msg) => void onSignal(msg),
    () => {
      if (role === "shop" && !closed) {
        send({ kind: "ready" });
        readyTimer = setInterval(() => send({ kind: "ready" }), 2000);
      }
    },
  );

  function close() {
    if (closed) return;
    closed = true;
    if (readyTimer) clearInterval(readyTimer);
    pc?.close();
    pc = null;
    transport.close();
  }

  return {
    hangup() {
      if (closed) return;
      send({ kind: "hangup" });
      // give the message a moment to leave before closing the channel
      setTimeout(close, 300);
    },
    close,
  };
}

/** Tell a waiting buyer the shop can't take the call right now. */
export async function sendDecline(token: string) {
  const channel = supabase.channel(callChannelName(token), { config: { broadcast: { self: false } } });
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, 4000);
    channel.subscribe(async (status) => {
      if (status === "SUBSCRIBED") {
        await channel.send({ type: "broadcast", event: "signal", payload: { kind: "decline" } });
        clearTimeout(timer);
        resolve();
      }
    });
  });
  setTimeout(() => void supabase.removeChannel(channel), 300);
}
