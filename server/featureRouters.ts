import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import {
  alpacaCredentials,
  equitySnapshots,
  strategies,
  strategyExecutions,
  strategyOrders,
} from "../drizzle/schema";
import { cancelOrder, getAccount, getClock, getOrder, getPositions, verifyCredentials } from "./alpaca";
import { parseOccSymbol } from "./optionSymbol";
import { getDb } from "./db";
import { decryptString, encryptString, lastChars } from "./encryption";
import { protectedProcedure, router } from "./_core/trpc";
import { convertIdeaToRule, strategyRuleSchema } from "./strategyRule";
import { getStrategyExecutions, getUserAlpacaAuth } from "./strategyEngine";

/* ------------------------------ settings ------------------------------ */

export const settingsRouter = router({
  /** Get current Alpaca credential metadata (never returns the raw secret). */
  getCredentials: protectedProcedure.query(async ({ ctx }) => {
    const db = await getDb();
    if (!db) return null;
    const rows = await db
      .select()
      .from(alpacaCredentials)
      .where(eq(alpacaCredentials.userId, ctx.user.id))
      .limit(1);
    const row = rows[0];
    if (!row) return null;
    return {
      keyHint: row.keyHint,
      baseUrl: row.baseUrl,
      lastVerifiedAt: row.lastVerifiedAt,
      hasCredentials: true as const,
    };
  }),

  /** Save Alpaca credentials, encrypted. Verifies them with Alpaca first. */
  saveCredentials: protectedProcedure
    .input(
      z.object({
        keyId: z.string().min(8).max(128),
        secret: z.string().min(8).max(256),
        baseUrl: z
          .string()
          .url()
          .optional()
          .default("https://paper-api.alpaca.markets"),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });

      // Verify with Alpaca first
      try {
        await verifyCredentials({
          keyId: input.keyId,
          secret: input.secret,
          tradingBase: input.baseUrl,
        });
      } catch (e) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Alpaca rejected credentials: ${(e as Error).message}`,
        });
      }

      const keyIdEncrypted = encryptString(input.keyId);
      const secretEncrypted = encryptString(input.secret);
      const keyHint = lastChars(input.keyId, 4);

      // Upsert (one row per user)
      const existing = await db
        .select()
        .from(alpacaCredentials)
        .where(eq(alpacaCredentials.userId, ctx.user.id))
        .limit(1);
      if (existing[0]) {
        await db
          .update(alpacaCredentials)
          .set({
            keyIdEncrypted,
            secretEncrypted,
            baseUrl: input.baseUrl,
            keyHint,
            lastVerifiedAt: new Date(),
          })
          .where(eq(alpacaCredentials.userId, ctx.user.id));
      } else {
        await db.insert(alpacaCredentials).values({
          userId: ctx.user.id,
          keyIdEncrypted,
          secretEncrypted,
          baseUrl: input.baseUrl,
          keyHint,
          lastVerifiedAt: new Date(),
        });
      }
      return { ok: true } as const;
    }),

  /** Delete the saved Alpaca credentials. */
  deleteCredentials: protectedProcedure.mutation(async ({ ctx }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
    await db.delete(alpacaCredentials).where(eq(alpacaCredentials.userId, ctx.user.id));
    return { ok: true } as const;
  }),

  /** Test Alpaca connectivity using the stored credentials. */
  testConnection: protectedProcedure.mutation(async ({ ctx }) => {
    const auth = await getUserAlpacaAuth(ctx.user.id);
    if (!auth) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: "No credentials saved. Please configure your Alpaca API keys first.",
      });
    }
    try {
      const acct = await getAccount(auth);
      return {
        ok: true as const,
        accountStatus: acct.status,
        equity: acct.equity,
        buyingPower: acct.buying_power,
      };
    } catch (e) {
      throw new TRPCError({ code: "BAD_REQUEST", message: (e as Error).message });
    }
  }),
});

/* ------------------------------ account/portfolio ------------------------------ */

export const accountRouter = router({
  /** Live market clock (open / next open / next close). */
  clock: protectedProcedure.query(async ({ ctx }) => {
    const auth = await getUserAlpacaAuth(ctx.user.id);
    if (!auth) return null;
    try {
      const c = await getClock(auth);
      return {
        isOpen: c.is_open,
        timestamp: c.timestamp,
        nextOpen: c.next_open,
        nextClose: c.next_close,
      };
    } catch (e) {
      console.warn("[account.clock] failed:", (e as Error).message);
      return null;
    }
  }),

  summary: protectedProcedure.query(async ({ ctx }) => {
    const auth = await getUserAlpacaAuth(ctx.user.id);
    if (!auth) return null;

    // Fetch independently so positions failure doesn't take down account info, and vice versa.
    const [acctRes, posRes] = await Promise.allSettled([getAccount(auth), getPositions(auth)]);

    if (acctRes.status === "rejected") {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `Alpaca account fetch failed: ${(acctRes.reason as Error).message}`,
      });
    }
    const acct = acctRes.value;
    const equity = Number(acct.equity);
    const lastEquity = Number(acct.last_equity);
    const todayPnL = equity - lastEquity;
    const todayPnLPercent = lastEquity ? (todayPnL / lastEquity) * 100 : 0;

    type StockPos = {
      symbol: string;
      qty: number;
      avgEntry: number;
      currentPrice: number;
      marketValue: number;
      unrealizedPL: number;
      unrealizedPLPercent: number;
      changeToday: number;
      side: "long" | "short";
    };
    type OptionPos = StockPos & {
      underlying: string;
      expiry: string;
      optionType: "call" | "put";
      strike: number;
    };
    const stocks: StockPos[] = [];
    const options: OptionPos[] = [];
    let positionsError: string | null = null;

    if (posRes.status === "fulfilled") {
      const positions = posRes.value ?? [];
      console.log(`[account.summary] user=${ctx.user.id} positions_count=${positions.length}`);
      for (const p of positions) {
        const base = {
          symbol: p.symbol,
          qty: Number(p.qty),
          avgEntry: Number(p.avg_entry_price),
          currentPrice: Number(p.current_price),
          marketValue: Number(p.market_value),
          unrealizedPL: Number(p.unrealized_pl),
          unrealizedPLPercent: Number(p.unrealized_plpc) * 100,
          changeToday: Number(p.change_today) * 100,
          side: p.side,
        };
        const opt = parseOccSymbol(p.symbol);
        if (opt) {
          options.push({
            ...base,
            underlying: opt.underlying,
            expiry: opt.expiry,
            optionType: opt.type,
            strike: opt.strike,
          });
        } else {
          stocks.push(base);
        }
      }
    } else {
      positionsError = (posRes.reason as Error).message;
      console.error(`[account.summary] positions fetch failed:`, positionsError);
    }

    return {
      equity,
      cash: Number(acct.cash),
      buyingPower: Number(acct.buying_power),
      portfolioValue: Number(acct.portfolio_value),
      todayPnL,
      todayPnLPercent,
      accountStatus: acct.status,
      // Backwards compatible: keep `positions` as combined list (legacy clients).
      positions: [...stocks, ...options],
      stocks,
      options,
      positionsError,
    };
  }),
});

export const equityRouter = router({
  history: protectedProcedure
    .input(z.object({ limit: z.number().int().min(1).max(1000).default(200) }).optional())
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) return [];
      const rows = await db
        .select()
        .from(equitySnapshots)
        .where(eq(equitySnapshots.userId, ctx.user.id))
        .orderBy(asc(equitySnapshots.recordedAt))
        .limit(input?.limit ?? 200);
      return rows.map((r) => ({
        recordedAt: r.recordedAt,
        equity: Number(r.equity),
      }));
    }),
});

/* ------------------------------ strategies ------------------------------ */

export const strategiesRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const db = await getDb();
    if (!db) return [];
    return db
      .select()
      .from(strategies)
      .where(eq(strategies.userId, ctx.user.id))
      .orderBy(desc(strategies.createdAt));
  }),

  /** Preview the structured rule that the LLM derives from a natural-language idea. */
  preview: protectedProcedure
    .input(z.object({ ideaText: z.string().min(4).max(2000) }))
    .mutation(async ({ input }) => {
      try {
        return await convertIdeaToRule(input.ideaText);
      } catch (e) {
        throw new TRPCError({ code: "BAD_REQUEST", message: (e as Error).message });
      }
    }),

  /**
   * Create a strategy. If `rule` is supplied (e.g. user has tweaked it),
   * use it directly; otherwise call the LLM to convert the idea.
   */
  create: protectedProcedure
    .input(
      z.object({
        ideaText: z.string().min(4).max(2000),
        name: z.string().min(1).max(200).optional(),
        description: z.string().max(500).optional(),
        rule: z.unknown().optional(),
        activate: z.boolean().default(false),
        extendedHours: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });

      let name = input.name;
      let description = input.description;
      let rule = input.rule;

      if (!rule || !name || !description) {
        try {
          const conv = await convertIdeaToRule(input.ideaText);
          name = name ?? conv.name;
          description = description ?? conv.description;
          rule = rule ?? conv.rule;
        } catch (e) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `Could not convert idea to rule: ${(e as Error).message}`,
          });
        }
      }

      // Always re-validate the rule (handles raw rules from preview where quantity
      // may be 0/null/missing). The schema normalizes quantity to >=1.
      let normalizedRule;
      try {
        normalizedRule = strategyRuleSchema.parse(rule);
      } catch (e) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Invalid strategy rule: ${(e as Error).message}`,
        });
      }

      const result = await db.insert(strategies).values({
        userId: ctx.user.id,
        name: name!,
        description,
        ideaText: input.ideaText,
        rule: normalizedRule as object,
        status: input.activate ? "active" : "paused",
        extendedHours: input.extendedHours,
      });
      const insertId = (result as unknown as { insertId?: number }).insertId;
      return { id: insertId ?? null };
    }),

  setExtendedHours: protectedProcedure
    .input(z.object({ id: z.number().int().positive(), extendedHours: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      await db
        .update(strategies)
        .set({ extendedHours: input.extendedHours })
        .where(and(eq(strategies.id, input.id), eq(strategies.userId, ctx.user.id)));
      return { ok: true } as const;
    }),

  setStatus: protectedProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        status: z.enum(["active", "paused", "stopped"]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      // Ownership enforced via composite where clause.
      await db
        .update(strategies)
        .set({ status: input.status })
        .where(and(eq(strategies.id, input.id), eq(strategies.userId, ctx.user.id)));
      return { ok: true } as const;
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "DB unavailable" });
      await db
        .delete(strategies)
        .where(and(eq(strategies.id, input.id), eq(strategies.userId, ctx.user.id)));
      return { ok: true } as const;
    }),

  executions: protectedProcedure
    .input(z.object({ strategyId: z.number().int().positive(), limit: z.number().int().min(1).max(200).default(50) }))
    .query(async ({ ctx, input }) => {
      return getStrategyExecutions(input.strategyId, ctx.user.id, input.limit);
    }),
});

/* ------------------------------ orders ------------------------------ */

export const ordersRouter = router({
  list: protectedProcedure
    .input(z.object({ limit: z.number().int().min(1).max(500).default(200) }).optional())
    .query(async ({ ctx, input }) => {
      const db = await getDb();
      if (!db) return [];
      // Get orders + strategy name (do JS join to keep it simple)
      const rows = await db
        .select()
        .from(strategyOrders)
        .where(eq(strategyOrders.userId, ctx.user.id))
        .orderBy(desc(strategyOrders.submittedAt))
        .limit(input?.limit ?? 200);

      // Live-sync any open orders so accepted -> filled propagates without waiting for cron.
      const OPEN = new Set([
        "new",
        "accepted",
        "pending_new",
        "accepted_for_bidding",
        "pending_replace",
        "pending_cancel",
        "partially_filled",
      ]);
      const openRows = rows.filter((r) => OPEN.has(r.status));
      if (openRows.length > 0) {
        const auth = await getUserAlpacaAuth(ctx.user.id);
        if (auth) {
          await Promise.all(
            openRows.map(async (r) => {
              try {
                const live = await getOrder(auth, r.alpacaOrderId);
                const updated: Record<string, unknown> = { status: live.status };
                if (live.filled_avg_price) updated.filledPrice = Number(live.filled_avg_price);
                if (live.filled_qty) updated.filledQty = Number(live.filled_qty);
                if (live.filled_at) updated.filledAt = new Date(live.filled_at);
                if (live.status !== r.status || updated.filledPrice || updated.filledQty) {
                  await db.update(strategyOrders).set(updated).where(eq(strategyOrders.id, r.id));
                  // Mutate the in-memory row for the returned response
                  r.status = live.status;
                  if (updated.filledPrice !== undefined) r.filledPrice = updated.filledPrice as number;
                  if (updated.filledQty !== undefined) r.filledQty = updated.filledQty as number;
                  if (updated.filledAt !== undefined) r.filledAt = updated.filledAt as Date;
                }
              } catch (e) {
                console.warn(`[orders.list] sync ${r.alpacaOrderId} failed:`, (e as Error).message);
              }
            }),
          );
        }
      }

      const stratIds = Array.from(new Set(rows.map((r) => r.strategyId)));
      const stratRows = stratIds.length
        ? await db.select().from(strategies).where(eq(strategies.userId, ctx.user.id))
        : [];
      const idToName = new Map(stratRows.map((s) => [s.id, s.name]));
      return rows.map((r) => ({
        id: r.id,
        alpacaOrderId: r.alpacaOrderId,
        symbol: r.symbol,
        side: r.side,
        quantity: Number(r.quantity),
        type: r.type,
        status: r.status,
        filledPrice: r.filledPrice !== null ? Number(r.filledPrice) : null,
        filledQty: r.filledQty !== null ? Number(r.filledQty) : null,
        submittedAt: r.submittedAt,
        filledAt: r.filledAt,
        strategyId: r.strategyId,
        strategyName: idToName.get(r.strategyId) ?? "(deleted strategy)",
      }));
    }),

  cancel: protectedProcedure
    .input(z.object({ alpacaOrderId: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const auth = await getUserAlpacaAuth(ctx.user.id);
      if (!auth)
        throw new TRPCError({ code: "PRECONDITION_FAILED", message: "No Alpaca credentials" });
      try {
        await cancelOrder(auth, input.alpacaOrderId);
        return { ok: true } as const;
      } catch (e) {
        throw new TRPCError({ code: "BAD_REQUEST", message: (e as Error).message });
      }
    }),
});
