import { describe, expect, it } from "vitest";
import { classifySession } from "./marketSession";

/**
 * Helper to construct a Date for an ET wall-clock time on a given weekday.
 * We use ISO with -04:00 (EDT) for May which avoids DST ambiguity in tests.
 */
function et(date: string): Date {
  return new Date(`${date}-04:00`);
}

describe("classifySession", () => {
  it("returns 'open' whenever Alpaca clock says open (regardless of ET)", () => {
    expect(classifySession(et("2026-05-13T10:30:00"), true)).toBe("open");
  });

  it("classifies pre-market 04:00-09:30 ET on a weekday", () => {
    expect(classifySession(et("2026-05-13T04:00:00"), false)).toBe("pre");
    expect(classifySession(et("2026-05-13T09:29:00"), false)).toBe("pre");
  });

  it("classifies after-hours 16:00-20:00 ET on a weekday", () => {
    expect(classifySession(et("2026-05-13T16:00:00"), false)).toBe("after");
    expect(classifySession(et("2026-05-13T19:59:00"), false)).toBe("after");
  });

  it("classifies overnight as closed", () => {
    expect(classifySession(et("2026-05-13T00:30:00"), false)).toBe("closed");
    expect(classifySession(et("2026-05-13T20:01:00"), false)).toBe("closed");
    expect(classifySession(et("2026-05-13T03:59:00"), false)).toBe("closed");
  });

  it("treats Saturday/Sunday as closed even within hours", () => {
    // 2026-05-16 is a Saturday
    expect(classifySession(et("2026-05-16T11:00:00"), false)).toBe("closed");
    // 2026-05-17 is a Sunday
    expect(classifySession(et("2026-05-17T05:00:00"), false)).toBe("closed");
  });
});
