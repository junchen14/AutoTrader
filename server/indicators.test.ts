import { describe, expect, it } from "vitest";
import { ema, evaluateCondition, pctChange, rsi, sma } from "./indicators";

describe("indicators", () => {
  describe("sma", () => {
    it("returns simple average of last N closes", () => {
      expect(sma([1, 2, 3, 4, 5], 5)).toBe(3);
      expect(sma([10, 20, 30, 40], 2)).toBe(35);
    });
    it("returns null when not enough data", () => {
      expect(sma([1, 2], 5)).toBeNull();
      expect(sma([1, 2, 3], 0)).toBeNull();
    });
  });

  describe("ema", () => {
    it("returns a number when there is enough data", () => {
      const result = ema([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5);
      expect(result).not.toBeNull();
      expect(result!).toBeGreaterThan(5);
      expect(result!).toBeLessThan(10);
    });
    it("returns null when insufficient data", () => {
      expect(ema([1, 2], 5)).toBeNull();
    });
  });

  describe("rsi", () => {
    it("equals 100 when there are no losses", () => {
      const closes = Array.from({ length: 20 }, (_, i) => 100 + i);
      expect(rsi(closes, 14)).toBe(100);
    });
    it("returns null when insufficient data", () => {
      expect(rsi([1, 2, 3], 14)).toBeNull();
    });
    it("returns a value between 0 and 100 for mixed series", () => {
      const closes = [44, 45, 43, 46, 47, 45, 48, 50, 49, 51, 52, 53, 50, 49, 52, 54];
      const r = rsi(closes, 14);
      expect(r).not.toBeNull();
      expect(r!).toBeGreaterThan(0);
      expect(r!).toBeLessThan(100);
    });
  });

  describe("pctChange", () => {
    it("computes percent change", () => {
      expect(pctChange(100, 110)).toBeCloseTo(10);
      expect(pctChange(100, 90)).toBeCloseTo(-10);
      expect(pctChange(0, 100)).toBe(0);
    });
  });

  describe("evaluateCondition", () => {
    it("supports basic comparisons", () => {
      expect(evaluateCondition("lt", 5, 10)).toBe(true);
      expect(evaluateCondition("lte", 10, 10)).toBe(true);
      expect(evaluateCondition("gt", 11, 10)).toBe(true);
      expect(evaluateCondition("gte", 10, 10)).toBe(true);
    });
    it("supports crosses_above with previous value", () => {
      expect(evaluateCondition("crosses_above", 11, 10, 9)).toBe(true);
      expect(evaluateCondition("crosses_above", 11, 10, 10.5)).toBe(false);
    });
    it("supports crosses_below with previous value", () => {
      expect(evaluateCondition("crosses_below", 9, 10, 11)).toBe(true);
      expect(evaluateCondition("crosses_below", 9, 10, 9.5)).toBe(false);
    });
    it("falls back to static comparison when previous is undefined", () => {
      expect(evaluateCondition("crosses_above", 11, 10)).toBe(true);
      expect(evaluateCondition("crosses_below", 9, 10)).toBe(true);
    });
  });
});
