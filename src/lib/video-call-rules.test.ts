import { describe, expect, it } from "vitest";
import { displayCallStatus, isRinging } from "./video-call-rules";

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
