import { z } from "zod";
import { invokeLLM } from "./_core/llm";

/**
 * Canonical structured strategy rule. Captures exactly the required fields:
 * symbol, indicator, condition, threshold, action, quantity.
 */
export const strategyRuleSchema = z.object({
  symbol: z.string().min(1).max(10).transform((s) => s.toUpperCase()),
  indicator: z.enum(["price", "sma", "ema", "rsi", "pct_change_today"]),
  period: z.number().int().min(2).max(200).optional(),
  condition: z.enum(["lt", "lte", "gt", "gte", "crosses_above", "crosses_below"]),
  threshold: z.number(),
  action: z.enum(["buy", "sell"]),
  // Coerce strings to numbers, fall back to 1 if missing/0/NaN, clamp to [1, 10000].
  quantity: z
    .preprocess((v) => {
      if (v === undefined || v === null || v === "") return 1;
      const n = typeof v === "number" ? v : Number(v);
      if (!Number.isFinite(n) || n <= 0) return 1;
      return Math.min(Math.max(Math.floor(n), 1), 10000);
    }, z.number().int().min(1).max(10000)),
  cooldownMinutes: z.number().int().min(1).max(60 * 24 * 7).optional(),
});

export type StrategyRule = z.infer<typeof strategyRuleSchema>;

const SYSTEM_PROMPT = `You are an assistant that converts a user's plain-English trading idea
into a single structured JSON rule. Always return JSON that matches the provided schema.

Indicators:
- "price": current/last trade price (no period)
- "sma": simple moving average (requires "period" in bars)
- "ema": exponential moving average (requires "period" in bars)
- "rsi": relative strength index (period defaults to 14)
- "pct_change_today": percent change since today's first bar (no period)

Conditions: lt, lte, gt, gte, crosses_above, crosses_below.
Actions: buy or sell. Quantity is the number of shares (default 1 if user doesn't say).

Return a short, descriptive "name" (3-6 words) and a one-sentence "description"
in addition to the rule.`;

export type ConvertedStrategy = {
  name: string;
  description: string;
  rule: StrategyRule;
};

/**
 * Convert a user's idea text into a structured strategy.
 * Throws if the LLM output cannot be coerced into the schema.
 */
export async function convertIdeaToRule(ideaText: string): Promise<ConvertedStrategy> {
  const response = await invokeLLM({
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: `Trading idea: ${ideaText}` },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "trading_strategy",
        strict: true,
        schema: {
          type: "object",
          additionalProperties: false,
          required: ["name", "description", "rule"],
          properties: {
            name: { type: "string", description: "Short name 3-6 words" },
            description: { type: "string", description: "One sentence summary" },
            rule: {
              type: "object",
              additionalProperties: false,
              required: [
                "symbol",
                "indicator",
                "period",
                "condition",
                "threshold",
                "action",
                "quantity",
                "cooldownMinutes",
              ],
              properties: {
                symbol: { type: "string", description: "Ticker symbol uppercase" },
                indicator: {
                  type: "string",
                  enum: ["price", "sma", "ema", "rsi", "pct_change_today"],
                },
                period: {
                  type: ["integer", "null"],
                  description: "Period in bars for sma/ema/rsi; null otherwise",
                },
                condition: {
                  type: "string",
                  enum: ["lt", "lte", "gt", "gte", "crosses_above", "crosses_below"],
                },
                threshold: { type: "number" },
                action: { type: "string", enum: ["buy", "sell"] },
                quantity: { type: "number", description: "Shares to trade" },
                cooldownMinutes: {
                  type: ["integer", "null"],
                  description: "Min minutes between triggers; default 60",
                },
              },
            },
          },
        },
      },
    },
  });

  const raw = response?.choices?.[0]?.message?.content;
  if (!raw || typeof raw !== "string") {
    throw new Error("LLM returned no content");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    throw new Error(`LLM output was not valid JSON: ${(e as Error).message}`);
  }

  // Normalize null → undefined for optional fields before zod parse
  const norm = parsed as { name?: string; description?: string; rule?: Record<string, unknown> };
  if (norm?.rule) {
    if (norm.rule.period === null) delete norm.rule.period;
    if (norm.rule.cooldownMinutes === null) delete norm.rule.cooldownMinutes;
    // Default quantity to 1 if LLM returned 0/null/missing.
    const q = norm.rule.quantity;
    if (q === null || q === undefined || (typeof q === "number" && q <= 0)) {
      norm.rule.quantity = 1;
    }
  }

  const finalSchema = z.object({
    name: z.string().min(1).max(120),
    description: z.string().min(1).max(500),
    rule: strategyRuleSchema,
  });
  return finalSchema.parse(norm);
}
