import { and, desc, eq } from "drizzle-orm";
import {
  alpacaCredentials,
  equitySnapshots,
  strategies,
  strategyExecutions,
  strategyOrders,
  type Strategy,
} from "../drizzle/schema";
import {
  getAccount,
  getBars,
  getClock,
  getLatestTrade,
  placeOrder,
  type AlpacaAuth,
  type AlpacaClock,
} from "./alpaca";
import { getDb } from "./db";
import { decryptString } from "./encryption";
import {
  ema,
  evaluateCondition,
  pctChange,
  rsi,
  sma,
  type Condition,
} from "./indicators";
import { strategyRuleSchema, type StrategyRule } from "./strategyRule";

/**
 * Decrypt and return the user's Alpaca auth, or null if missing.
 */
export async function getUserAlpacaAuth(userId: number): Promise<AlpacaAuth | null> {
  const db = await getDb();
  if (!db) return null;
  const rows = await db
    .select()
    .from(alpacaCredentials)
    .where(eq(alpacaCredentials.userId, userId))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  return {
    keyId: decryptString(row.keyIdEncrypted),
    secret: decryptString(row.secretEncrypted),
    tradingBase: row.baseUrl ?? "https://paper-api.alpaca.markets",
  };
}

type EvalOutcome = {
  triggered: boolean;
  observed: number | null;
  message: string;
  orderRowId?: number;
};

/**
 * Evaluate a single strategy. Returns the outcome and (if triggered) places
 * an order through Alpaca, persists it, and updates the strategy timestamps.
 */
export async function evaluateStrategy(
  strategy: Strategy,
  auth: AlpacaAuth,
  clock?: AlpacaClock | null,
): Promise<EvalOutcome> {
  const db = await getDb();
  if (!db) {
    return { triggered: false, observed: null, message: "Database unavailable" };
  }

  // Skip outside RTH unless this strategy opts into extended hours
  if (clock && !clock.is_open && !strategy.extendedHours) {
    return {
      triggered: false,
      observed: null,
      message: `Skipped: market closed (next open ${new Date(clock.next_open).toLocaleString()})`,
    };
  }

  let rule: StrategyRule;
  try {
    rule = strategyRuleSchema.parse(strategy.rule);
  } catch (e) {
    return {
      triggered: false,
      observed: null,
      message: `Invalid rule: ${(e as Error).message}`,
    };
  }

  // Cooldown check
  const cooldownMs = (rule.cooldownMinutes ?? 60) * 60 * 1000;
  if (
    strategy.lastTriggeredAt &&
    Date.now() - new Date(strategy.lastTriggeredAt).getTime() < cooldownMs
  ) {
    const minsLeft = Math.ceil(
      (cooldownMs - (Date.now() - new Date(strategy.lastTriggeredAt).getTime())) / 60000,
    );
    return {
      triggered: false,
      observed: null,
      message: `In cooldown (${minsLeft}m remaining)`,
    };
  }

  // Compute observed indicator value
  let observed: number | null = null;
  let previous: number | undefined;
  try {
    if (rule.indicator === "price") {
      observed = await getLatestTrade(auth, rule.symbol);
    } else if (rule.indicator === "pct_change_today") {
      const bars = await getBars(auth, rule.symbol, { timeframe: "1Day", limit: 2 });
      if (bars.length >= 1) {
        const today = bars[bars.length - 1];
        observed = pctChange(today.o, today.c);
      }
    } else {
      const period = rule.period ?? (rule.indicator === "rsi" ? 14 : 20);
      const lookback = Math.max(period * 3, period + 5);
      const bars = await getBars(auth, rule.symbol, {
        timeframe: "1Day",
        limit: lookback,
      });
      const closes = bars.map((b) => b.c);
      if (rule.indicator === "sma") {
        observed = sma(closes, period);
        previous = sma(closes.slice(0, -1), period) ?? undefined;
      } else if (rule.indicator === "ema") {
        observed = ema(closes, period);
        previous = ema(closes.slice(0, -1), period) ?? undefined;
      } else if (rule.indicator === "rsi") {
        observed = rsi(closes, period);
        previous = rsi(closes.slice(0, -1), period) ?? undefined;
      }
    }
  } catch (e) {
    return {
      triggered: false,
      observed: null,
      message: `Market data error: ${(e as Error).message}`,
    };
  }

  if (observed === null || Number.isNaN(observed)) {
    return {
      triggered: false,
      observed: null,
      message: "Insufficient market data",
    };
  }

  const triggered = evaluateCondition(
    rule.condition as Condition,
    observed,
    rule.threshold,
    previous,
  );

  if (!triggered) {
    return {
      triggered: false,
      observed,
      message: `Observed ${observed.toFixed(4)} did not satisfy ${rule.condition} ${rule.threshold}`,
    };
  }

  // Place order — use limit order with extended_hours when needed
  try {
    const useExtended = !!strategy.extendedHours && !!clock && !clock.is_open;
    // For extended-hours limit orders, derive a marketable limit price from the latest trade
    let limitPrice: number | undefined;
    if (useExtended) {
      try {
        const last = await getLatestTrade(auth, rule.symbol);
        // Cross the spread by 0.5% in the trade direction
        limitPrice = rule.action === "buy" ? last * 1.005 : last * 0.995;
        limitPrice = Math.round(limitPrice * 100) / 100;
      } catch {
        // fall through; placeOrder will throw if limit_price required
      }
    }
    const order = await placeOrder(auth, {
      symbol: rule.symbol,
      qty: rule.quantity,
      side: rule.action,
      extendedHours: useExtended,
      limitPrice,
    });
    const insert = await db.insert(strategyOrders).values({
      userId: strategy.userId,
      strategyId: strategy.id,
      alpacaOrderId: order.id,
      symbol: order.symbol,
      side: order.side,
      quantity: Number(order.qty),
      type: order.type,
      status: order.status,
      filledPrice: order.filled_avg_price ? Number(order.filled_avg_price) : null,
      filledQty: order.filled_qty ? Number(order.filled_qty) : null,
      submittedAt: new Date(order.submitted_at ?? order.created_at),
      filledAt: order.filled_at ? new Date(order.filled_at) : null,
      raw: order as unknown as Record<string, unknown>,
    });
    const orderRowId = (insert as unknown as { insertId?: number }).insertId;
    await db
      .update(strategies)
      .set({ lastTriggeredAt: new Date() })
      .where(eq(strategies.id, strategy.id));
    return {
      triggered: true,
      observed,
      message: `Triggered: ${rule.action.toUpperCase()} ${rule.quantity} ${rule.symbol} (Alpaca order ${order.id})`,
      orderRowId,
    };
  } catch (e) {
    return {
      triggered: false,
      observed,
      message: `Order error: ${(e as Error).message}`,
    };
  }
}

/**
 * Evaluate all active strategies across all users with credentials.
 * Logs every evaluation to strategyExecutions.
 */
export async function runAllActiveStrategies(): Promise<{ evaluated: number; triggered: number }> {
  const db = await getDb();
  if (!db) return { evaluated: 0, triggered: 0 };

  const activeStrats = await db
    .select()
    .from(strategies)
    .where(eq(strategies.status, "active"));

  // Cache per-user auth + clock to avoid re-decrypting / re-fetching
  const authCache = new Map<number, AlpacaAuth | null>();
  const clockCache = new Map<number, AlpacaClock | null>();
  let triggered = 0;

  for (const strat of activeStrats) {
    let auth = authCache.get(strat.userId);
    if (auth === undefined) {
      auth = await getUserAlpacaAuth(strat.userId);
      authCache.set(strat.userId, auth);
    }
    if (!auth) {
      await db.insert(strategyExecutions).values({
        userId: strat.userId,
        strategyId: strat.id,
        triggered: false,
        message: "No Alpaca credentials configured",
      });
      continue;
    }

    let clock = clockCache.get(strat.userId);
    if (clock === undefined) {
      try {
        clock = await getClock(auth);
      } catch {
        clock = null;
      }
      clockCache.set(strat.userId, clock);
    }

    const outcome = await evaluateStrategy(strat, auth, clock);
    let rule: StrategyRule | null = null;
    try {
      rule = strategyRuleSchema.parse(strat.rule);
    } catch {
      // ignore
    }
    await db.insert(strategyExecutions).values({
      userId: strat.userId,
      strategyId: strat.id,
      triggered: outcome.triggered,
      observedValue: outcome.observed,
      threshold: rule?.threshold ?? null,
      message: outcome.message,
      orderId: outcome.orderRowId ?? null,
    });
    await db
      .update(strategies)
      .set({ lastEvaluatedAt: new Date() })
      .where(eq(strategies.id, strat.id));
    if (outcome.triggered) triggered += 1;
  }

  return { evaluated: activeStrats.length, triggered };
}

/**
 * Snapshot equity for every user that has Alpaca credentials.
 */
export async function snapshotAllEquity(): Promise<{ snapshots: number }> {
  const db = await getDb();
  if (!db) return { snapshots: 0 };

  const creds = await db.select().from(alpacaCredentials);
  let count = 0;
  for (const cred of creds) {
    try {
      const auth: AlpacaAuth = {
        keyId: decryptString(cred.keyIdEncrypted),
        secret: decryptString(cred.secretEncrypted),
        tradingBase: cred.baseUrl ?? "https://paper-api.alpaca.markets",
      };
      const acct = await getAccount(auth);
      await db.insert(equitySnapshots).values({
        userId: cred.userId,
        equity: Number(acct.equity),
        cash: Number(acct.cash),
        buyingPower: Number(acct.buying_power),
      });
      count += 1;
    } catch (e) {
      console.warn(`[snapshotEquity] user ${cred.userId} failed:`, (e as Error).message);
    }
  }
  return { snapshots: count };
}

/**
 * Convenience: latest N executions for a strategy (newest first).
 */
export async function getStrategyExecutions(strategyId: number, userId: number, limit = 50) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(strategyExecutions)
    .where(
      and(
        eq(strategyExecutions.strategyId, strategyId),
        eq(strategyExecutions.userId, userId),
      ),
    )
    .orderBy(desc(strategyExecutions.evaluatedAt))
    .limit(limit);
}
