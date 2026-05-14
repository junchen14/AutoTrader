import { describe, expect, it } from "vitest";
import { isOptionSymbol, parseOccSymbol } from "./optionSymbol";

describe("parseOccSymbol", () => {
  it("parses an AAPL call", () => {
    const r = parseOccSymbol("AAPL250620C00200000");
    expect(r).toEqual({
      underlying: "AAPL",
      expiry: "2025-06-20",
      type: "call",
      strike: 200,
      raw: "AAPL250620C00200000",
    });
  });

  it("parses an SPY put with fractional strike", () => {
    const r = parseOccSymbol("SPY240315P00500500");
    expect(r).toMatchObject({
      underlying: "SPY",
      expiry: "2024-03-15",
      type: "put",
      strike: 500.5,
    });
  });

  it("handles internal whitespace (broker variants)", () => {
    const r = parseOccSymbol("SPY  240315P00500500");
    expect(r?.underlying).toBe("SPY");
    expect(r?.optionType ?? r?.type).toBe("put");
  });

  it("returns null for plain stock tickers", () => {
    expect(parseOccSymbol("AAPL")).toBeNull();
    expect(parseOccSymbol("BRK.B")).toBeNull();
    expect(isOptionSymbol("AAPL")).toBe(false);
  });

  it("returns null for malformed symbols", () => {
    expect(parseOccSymbol("")).toBeNull();
    expect(parseOccSymbol("FOO123BAR")).toBeNull();
    expect(parseOccSymbol("AAPL250620X00200000")).toBeNull();
  });

  it("isOptionSymbol returns true for valid OCC", () => {
    expect(isOptionSymbol("TSLA260116C01000000")).toBe(true);
  });
});
