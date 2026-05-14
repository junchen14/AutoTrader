import { describe, expect, it } from "vitest";
import { strategyRuleSchema } from "./strategyRule";

describe("strategyRuleSchema", () => {
  it("accepts a valid rule and uppercases the symbol", () => {
    const parsed = strategyRuleSchema.parse({
      symbol: "aapl",
      indicator: "rsi",
      period: 14,
      condition: "lt",
      threshold: 30,
      action: "buy",
      quantity: 1,
    });
    expect(parsed.symbol).toBe("AAPL");
    expect(parsed.indicator).toBe("rsi");
    expect(parsed.condition).toBe("lt");
    expect(parsed.threshold).toBe(30);
    expect(parsed.action).toBe("buy");
    expect(parsed.quantity).toBe(1);
  });

  it("rejects unknown indicator", () => {
    expect(() =>
      strategyRuleSchema.parse({
        symbol: "AAPL",
        indicator: "magic",
        condition: "lt",
        threshold: 30,
        action: "buy",
        quantity: 1,
      }),
    ).toThrow();
  });

  it("rejects non-positive quantity", () => {
    expect(() =>
      strategyRuleSchema.parse({
        symbol: "AAPL",
        indicator: "price",
        condition: "lt",
        threshold: 100,
        action: "buy",
        quantity: 0,
      }),
    ).toThrow();
  });

  it("rejects unknown condition", () => {
    expect(() =>
      strategyRuleSchema.parse({
        symbol: "AAPL",
        indicator: "price",
        condition: "equals",
        threshold: 100,
        action: "buy",
        quantity: 1,
      }),
    ).toThrow();
  });
});
