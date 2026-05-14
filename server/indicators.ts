/**
 * Pure technical-indicator helpers. Inputs are arrays of close prices
 * ordered oldest → newest. Each function returns the latest indicator value
 * (or null if not enough data).
 */

export function sma(closes: number[], period: number): number | null {
  if (closes.length < period || period <= 0) return null;
  const slice = closes.slice(-period);
  const sum = slice.reduce((a, b) => a + b, 0);
  return sum / period;
}

export function ema(closes: number[], period: number): number | null {
  if (closes.length < period || period <= 0) return null;
  const k = 2 / (period + 1);
  // Seed with SMA of first `period` values.
  let emaVal = closes.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < closes.length; i++) {
    emaVal = closes[i] * k + emaVal * (1 - k);
  }
  return emaVal;
}

export function rsi(closes: number[], period = 14): number | null {
  if (closes.length < period + 1) return null;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
  }
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

/**
 * Percent change between the first close (today's open ref) and last close (latest).
 * Used as a coarse "today's % change" indicator for RTH.
 */
export function pctChange(first: number, last: number): number {
  if (!first) return 0;
  return ((last - first) / first) * 100;
}

export type Condition = "lt" | "lte" | "gt" | "gte" | "crosses_above" | "crosses_below";

/**
 * Evaluate a condition on a single observed value vs threshold.
 * `crosses_*` requires a previous value for crossing detection; if not provided,
 * fall back to a static comparison.
 */
export function evaluateCondition(
  condition: Condition,
  observed: number,
  threshold: number,
  previous?: number,
): boolean {
  switch (condition) {
    case "lt":
      return observed < threshold;
    case "lte":
      return observed <= threshold;
    case "gt":
      return observed > threshold;
    case "gte":
      return observed >= threshold;
    case "crosses_above":
      if (previous === undefined) return observed > threshold;
      return previous <= threshold && observed > threshold;
    case "crosses_below":
      if (previous === undefined) return observed < threshold;
      return previous >= threshold && observed < threshold;
    default:
      return false;
  }
}
