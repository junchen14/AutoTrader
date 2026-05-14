/**
 * OCC option symbol parser.
 *
 * Format: ROOT(1-6 chars) + YYMMDD(6 digits) + C/P + STRIKE(8 digits, last 3 = decimal)
 * Example: "AAPL250620C00200000" -> AAPL, 2025-06-20, Call, strike $200.000
 *          "SPY  240315P00500500" -> SPY (with spaces), 2024-03-15, Put, $500.500
 *
 * Alpaca usually returns symbols without spaces. We match flexibly.
 */
export type ParsedOption = {
  underlying: string;
  expiry: string; // YYYY-MM-DD
  type: "call" | "put";
  strike: number;
  /** Original raw symbol */
  raw: string;
};

const OCC_RE = /^([A-Z]{1,6})\s*(\d{2})(\d{2})(\d{2})([CP])(\d{8})$/;

export function parseOccSymbol(symbol: string): ParsedOption | null {
  if (!symbol) return null;
  const m = OCC_RE.exec(symbol.trim());
  if (!m) return null;
  const [, root, yy, mm, dd, cp, strikeRaw] = m;
  const year = 2000 + parseInt(yy, 10);
  const month = parseInt(mm, 10);
  const day = parseInt(dd, 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const expiry = `${year.toString().padStart(4, "0")}-${mm}-${dd}`;
  const strike = parseInt(strikeRaw, 10) / 1000;
  return {
    underlying: root,
    expiry,
    type: cp === "C" ? "call" : "put",
    strike,
    raw: symbol,
  };
}

export function isOptionSymbol(symbol: string): boolean {
  return parseOccSymbol(symbol) !== null;
}
