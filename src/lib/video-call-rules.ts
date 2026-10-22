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
