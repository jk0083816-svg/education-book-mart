import { describe, expect, it } from "vitest";
import { displayCallStatus, formatSlot, isRinging, isShopOnline } from "./video-call-rules";
import { buildVideoCallRequestMessage } from "./whatsapp";

describe("video call ringing", () => {
  const start = new Date("2026-10-22T10:00:00Z");

  it("still rings 59 seconds after the buyer calls", () => {
    expect(isRinging("ringing", start, start.getTime() + 59_000)).toBe(true);
  });

  it("counts as missed once it has rung for 60 seconds", () => {
    expect(displayCallStatus("ringing", start, start.getTime() + 60_000)).toBe("missed");
  });

  it("keeps an answered call active however long it lasts", () => {
    expect(displayCallStatus("active", start, start.getTime() + 30 * 60_000)).toBe("active");
  });
});

describe("shopkeeper online status", () => {
  it("is online when the shop's admin panel is present", () => {
    expect(isShopOnline({ shop: [{ role: "shop" }] })).toBe(true);
  });

  it("is offline when only buyers are watching", () => {
    expect(isShopOnline({ abc: [{}], def: [{ role: "buyer" }] })).toBe(false);
  });
});

describe("offline call options", () => {
  it("names the book in the WhatsApp video call request", () => {
    const msg = buildVideoCallRequestMessage("Mathematics Trigonometry for Class 12");
    expect(msg).toContain("video call");
    expect(msg).toContain("Mathematics Trigonometry for Class 12");
  });

  it("shows schedule slots in 12-hour time", () => {
    expect(formatSlot(10)).toBe("10:00 AM");
    expect(formatSlot(12)).toBe("12:00 PM");
    expect(formatSlot(19)).toBe("7:00 PM");
  });
});
