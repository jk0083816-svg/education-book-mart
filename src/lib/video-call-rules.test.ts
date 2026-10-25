import { describe, expect, it } from "vitest";
import { callMediaConstraints, displayCallStatus, formatCallDuration, formatSlot, isRinging, isShopOnline, mediaErrorKind, mediaErrorMessage, toCallMode } from "./video-call-rules";
import { createLocalTransportPair } from "./peer-call";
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

describe("video and voice calls", () => {
  it("turns on the camera and microphone for a video call", () => {
    const c = callMediaConstraints("video");
    expect(c.video).toBeTruthy();
    expect(c.audio).toBeTruthy();
  });

  it("uses only the microphone for a voice call", () => {
    const c = callMediaConstraints("voice");
    expect(c.video).toBe(false);
    expect(c.audio).toBeTruthy();
  });

  it("treats anything other than voice as a video call", () => {
    expect(toCallMode("voice")).toBe("voice");
    expect(toCallMode("video")).toBe("video");
    expect(toCallMode(null)).toBe("video");
  });

  it("shows the call timer as minutes and seconds", () => {
    expect(formatCallDuration(7_000)).toBe("0:07");
    expect(formatCallDuration(754_000)).toBe("12:34");
    expect(formatCallDuration(3_723_000)).toBe("1:02:03");
  });
});

describe("camera and microphone errors", () => {
  const err = (name: string) => Object.assign(new Error("x"), { name });

  it("treats a refused permission as blocked", () => {
    expect(mediaErrorKind(err("NotAllowedError"))).toBe("blocked");
  });

  it("recognises a missing microphone", () => {
    expect(mediaErrorKind(err("NotFoundError"))).toBe("no-device");
  });

  it("recognises a microphone used by another app", () => {
    expect(mediaErrorKind(err("NotReadableError"))).toBe("busy");
  });

  it("tells preview-window users to open the site in its own tab", () => {
    expect(mediaErrorMessage("blocked", "voice", true)).toContain("own browser tab");
  });

  it("only mentions the microphone for a blocked voice call", () => {
    const msg = mediaErrorMessage("blocked", "voice");
    expect(msg).toContain("microphone");
    expect(msg).not.toContain("camera");
  });
});

describe("on-screen test call link", () => {
  it("passes messages to the other side only", async () => {
    const [buyer, shop] = createLocalTransportPair();
    const gotByShop: string[] = [];
    const gotByBuyer: string[] = [];
    shop.start((m) => gotByShop.push(m.kind), () => {});
    buyer.start((m) => gotByBuyer.push(m.kind), () => {});
    buyer.send({ kind: "hangup" });
    await new Promise((r) => setTimeout(r, 10));
    expect(gotByShop).toEqual(["hangup"]);
    expect(gotByBuyer).toEqual([]);
  });
});
