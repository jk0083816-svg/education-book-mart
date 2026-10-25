/** A buyer's call rings for this long before it counts as missed. */
export const RING_TIMEOUT_MS = 60_000;

export type CallStatus = "ringing" | "active" | "ended" | "missed" | "declined" | "cancelled" | "scheduled";

/** What the shopkeeper should see: a ringing call older than the timeout is missed. */
export function displayCallStatus(status: string, createdAt: string | Date, now: number = Date.now()): CallStatus {
  if (status === "ringing" && now - new Date(createdAt).getTime() >= RING_TIMEOUT_MS) return "missed";
  return status as CallStatus;
}

export function isRinging(status: string, createdAt: string | Date, now: number = Date.now()): boolean {
  return displayCallStatus(status, createdAt, now) === "ringing";
}

/** Secret room channel both sides join to connect the call. */
export function callChannelName(token: string): string {
  return `video-call-${token}`;
}

/** Shared channel where the shopkeeper's admin panel announces it is available. */
export const SHOP_PRESENCE_CHANNEL = "shop-presence";

type PresenceState = Record<string, Array<{ role?: unknown }>>;

/** The shop is online when at least one admin panel is announcing itself. */
export function isShopOnline(state: PresenceState): boolean {
  return Object.values(state).some((list) => list.some((p) => p.role === "shop"));
}

/** Hours (24h) a buyer can pick when scheduling a call. */
export const CALL_SLOT_HOURS = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19] as const;

export function formatSlot(hour: number): string {
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h}:00 ${hour < 12 ? "AM" : "PM"}`;
}

/** A call is either a video call (camera + microphone) or a voice call (microphone only). */
export type CallMode = "video" | "voice";

export function toCallMode(v: unknown): CallMode {
  return v === "voice" ? "voice" : "video";
}

/** What to ask the browser for: voice calls never turn the camera on. */
export function callMediaConstraints(mode: CallMode): MediaStreamConstraints {
  const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  if (mode === "voice") return { audio, video: false };
  return { audio, video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } } };
}

/** Call timer, e.g. 0:07, 12:34, 1:02:03. */
export function formatCallDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/** Why the browser refused the camera / microphone. */
export type MediaErrorKind = "blocked" | "no-device" | "busy" | "unsupported" | "unknown";

export function mediaErrorKind(err: unknown): MediaErrorKind {
  const name = err && typeof err === "object" && "name" in err ? String((err as { name: unknown }).name) : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") return "blocked";
  if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "OverconstrainedError") return "no-device";
  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") return "busy";
  if (name === "TypeError" || (err instanceof Error && /can't make calls/i.test(err.message))) return "unsupported";
  return "unknown";
}

/** A friendly explanation of a camera / microphone error, with what to do next. */
export function mediaErrorMessage(kind: MediaErrorKind, mode: CallMode, embedded = false): string {
  const devices = mode === "voice" ? "microphone" : "camera and microphone";
  switch (kind) {
    case "blocked":
      return embedded
        ? `This preview window isn't allowed to use your ${devices}. Open the site in its own browser tab and allow access when asked.`
        : `Your browser blocked the ${devices}. Click the lock icon next to the web address, allow the ${devices}, then try again.`;
    case "no-device":
      return `No ${mode === "voice" ? "microphone" : "camera or microphone"} was found on this device. Plug one in, then try again.`;
    case "busy":
      return `Your ${devices} is being used by another app (like Zoom or WhatsApp). Close it, then try again.`;
    case "unsupported":
      return "This browser can't make calls. Please use the latest Chrome, Edge, Firefox or Safari.";
    default:
      return `We couldn't turn on your ${devices}. Please allow access in your browser, then try again.`;
  }
}

/** True when the page is shown inside another page (like the editor preview). */
export function isEmbeddedPage(): boolean {
  try {
    return typeof window !== "undefined" && window.self !== window.top;
  } catch {
    return true;
  }
}
