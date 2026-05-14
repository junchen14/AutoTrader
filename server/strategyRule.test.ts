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

  it("defaults quantity to 1 when LLM returns 0/missing/null", () => {
    const a = strategyRuleSchema.parse({
      symbol: "AAPL",
      indicator: "price",
      condition: "lt",
      threshold: 100,
      action: "buy",
      quantity: 0,
    });
    expect(a.quantity).toBe(1);

    const b = strategyRuleSchema.parse({
      symbol: "AAPL",
      indicator: "price",
      condition: "lt",
      threshold: 100,
      action: "buy",
      quantity: null as unknown as number,
    });
    expect(b.quantity).toBe(1);

    const c = strategyRuleSchema.parse({
      symbol: "AAPL",
      indicator: "price",
      condition: "lt",
      threshold: 100,
      action: "buy",
    } as unknown as Record<string, unknown>);
    expect(c.quantity).toBe(1);
  });

  it("coerces string quantity and floors fractional shares", () => {
    const a = strategyRuleSchema.parse({
      symbol: "AAPL",
      indicator: "price",
      condition: "lt",
      threshold: 100,
      action: "buy",
      quantity: "5" as unknown as number,
    });
    expect(a.quantity).toBe(5);

    const b = strategyRuleSchema.parse({
      symbol: "AAPL",
      indicator: "price",
      condition: "lt",
      threshold: 100,
      action: "buy",
      quantity: 2.7,
    });
    expect(b.quantity).toBe(2);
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
