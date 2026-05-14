/**
 * Classify the current US equity market session label given Alpaca's clock.
 * Alpaca `is_open` is true only during Regular Trading Hours (9:30-16:00 ET, weekdays).
 * Pre-market = 04:00-09:30 ET, After-hours = 16:00-20:00 ET (weekdays).
 *
 * Implementation note: we determine the ET hour/minute via Intl.DateTimeFormat
 * with the America/New_York timezone so DST is handled automatically.
 */
export type MarketSession = "open" | "pre" | "after" | "closed";

export function classifySession(now: Date, isOpen: boolean): MarketSession {
  if (isOpen) return "open";
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = fmt.formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const weekday = get("weekday"); // Mon..Sun
  const hour = parseInt(get("hour") || "0", 10);
  const minute = parseInt(get("minute") || "0", 10);
  const totalMin = hour * 60 + minute;
  const isWeekday = ["Mon", "Tue", "Wed", "Thu", "Fri"].includes(weekday);
  if (!isWeekday) return "closed";
  // Pre-market: 04:00 - 09:30 ET
  if (totalMin >= 4 * 60 && totalMin < 9 * 60 + 30) return "pre";
  // After-hours: 16:00 - 20:00 ET
  if (totalMin >= 16 * 60 && totalMin < 20 * 60) return "after";
  return "closed";
}

export const SESSION_LABEL: Record<MarketSession, string> = {
  open: "Market open",
  pre: "Pre-market",
  after: "After-hours",
  closed: "Market closed",
};
