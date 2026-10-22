/** A buyer's call rings for this long before it counts as missed. */
export const RING_TIMEOUT_MS = 60_000;

export type CallStatus = "ringing" | "active" | "ended" | "missed" | "declined" | "cancelled";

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
