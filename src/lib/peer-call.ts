import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { callChannelName } from "./video-call-rules";

/**
 * One-to-one WebRTC call. Signalling messages travel over a Realtime broadcast
 * channel named after the call's secret room token.
 *  - shop (callee) joins after answering and repeats "ready" until it gets an offer
 *  - buyer (caller) answers each "ready" with a fresh offer tagged with an id
 *  - stale answers / ICE for old offers are ignored
 */
type Signal =
  | { kind: "ready" }
  | { kind: "offer"; oid: string; sdp: RTCSessionDescriptionInit }
  | { kind: "answer"; oid: string; sdp: RTCSessionDescriptionInit }
  | { kind: "ice"; oid: string; candidate: RTCIceCandidateInit }
  | { kind: "hangup" }
  | { kind: "decline" };

const ICE_SERVERS: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
];

export type PeerCallHandlers = {
  onRemoteStream: (s: MediaStream) => void;
  onConnected?: () => void;
  onShopJoined?: () => void;
  onHangup?: () => void;
  onDecline?: () => void;
  onFailed?: () => void;
};

export type PeerCall = { hangup: () => void; close: () => void };

export async function getCallMedia(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser can't make video calls.");
  try {
    return await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: { echoCancellation: true, noiseSuppression: true },
    });
  } catch (e) {
    // No camera? Fall back to voice only.
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      throw e;
    }
  }
}

export function stopStream(s: MediaStream | null | undefined) {
  s?.getTracks().forEach((t) => t.stop());
}

export function startPeerCall(opts: {
  token: string;
  role: "buyer" | "shop";
  localStream: MediaStream;
  handlers: PeerCallHandlers;
}): PeerCall {
  const { token, role, localStream, handlers } = opts;
  let pc: RTCPeerConnection | null = null;
  let currentOid = "";
  let pendingIce: RTCIceCandidateInit[] = [];
  let readyTimer: ReturnType<typeof setInterval> | null = null;
  let closed = false;
  let connectedOnce = false;

  const channel: RealtimeChannel = supabase.channel(callChannelName(token), {
    config: { broadcast: { self: false, ack: false } },
  });

  const send = (msg: Signal) => {
    void channel.send({ type: "broadcast", event: "signal", payload: msg });
  };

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

  channel.on("broadcast", { event: "signal" }, async ({ payload }) => {
    if (closed) return;
    const msg = payload as Signal;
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
      } else {
        if (msg.kind === "offer") {
          if (readyTimer) clearInterval(readyTimer);
          readyTimer = null;
          const p = newPeer(msg.oid);
          await p.setRemoteDescription(msg.sdp);
          const answer = await p.createAnswer();
          await p.setLocalDescription(answer);
          send({ kind: "answer", oid: msg.oid, sdp: answer });
          await flushIce();
        }
      }

      if (msg.kind === "ice" && msg.oid === currentOid) {
        if (pc?.remoteDescription) await pc.addIceCandidate(msg.candidate).catch(() => {});
        else pendingIce.push(msg.candidate);
      }
    } catch (err) {
      console.error("Video call signalling error", err);
    }
  });

  channel.subscribe((status) => {
    if (status === "SUBSCRIBED" && role === "shop" && !closed) {
      send({ kind: "ready" });
      readyTimer = setInterval(() => send({ kind: "ready" }), 2000);
    }
  });

  function close() {
    if (closed) return;
    closed = true;
    if (readyTimer) clearInterval(readyTimer);
    pc?.close();
    pc = null;
    void supabase.removeChannel(channel);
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
