import { boolean, double, int, json, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * Encrypted Alpaca credentials for paper trading.
 * keyIdEncrypted / secretEncrypted are AES-256-GCM payloads (iv:tag:ciphertext, all base64).
 */
export const alpacaCredentials = mysqlTable("alpacaCredentials", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().unique(),
  keyIdEncrypted: text("keyIdEncrypted").notNull(),
  secretEncrypted: text("secretEncrypted").notNull(),
  // The Alpaca base URL — paper or live. Default to paper.
  baseUrl: varchar("baseUrl", { length: 128 }).default("https://paper-api.alpaca.markets").notNull(),
  // Hint of the key id (last 4 chars) for UI display
  keyHint: varchar("keyHint", { length: 16 }),
  lastVerifiedAt: timestamp("lastVerifiedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type AlpacaCredential = typeof alpacaCredentials.$inferSelect;
export type InsertAlpacaCredential = typeof alpacaCredentials.$inferInsert;

/**
 * A trading strategy. Stores the natural-language idea plus structured rule.
 *
 * Rule schema (json):
 * {
 *   symbol: string,                       // e.g. "AAPL"
 *   indicator: "price" | "sma" | "ema" | "rsi" | "pct_change_today",
 *   period?: number,                      // for sma/ema/rsi (in bars)
 *   condition: "lt" | "lte" | "gt" | "gte" | "crosses_above" | "crosses_below",
 *   threshold: number,                    // numeric threshold or comparison value
 *   action: "buy" | "sell",
 *   quantity: number,                     // shares (integer)
 *   cooldownMinutes?: number              // optional — default 60
 * }
 */
export const strategies = mysqlTable("strategies", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  name: varchar("name", { length: 200 }).notNull(),
  description: text("description"),
  ideaText: text("ideaText").notNull(),
  rule: json("rule").notNull(),
  status: mysqlEnum("status", ["active", "paused", "stopped"]).default("paused").notNull(),
  // When true, the engine will evaluate and place orders during pre/post market using limit orders.
  extendedHours: boolean("extendedHours").default(false).notNull(),
  lastEvaluatedAt: timestamp("lastEvaluatedAt"),
  lastTriggeredAt: timestamp("lastTriggeredAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Strategy = typeof strategies.$inferSelect;
export type InsertStrategy = typeof strategies.$inferInsert;

/**
 * Orders placed by strategies. Mirrors Alpaca's order responses minimally,
 * plus a join key back to the strategy that created it.
 */
export const strategyOrders = mysqlTable("strategyOrders", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  strategyId: int("strategyId").notNull(),
  alpacaOrderId: varchar("alpacaOrderId", { length: 64 }).notNull(),
  symbol: varchar("symbol", { length: 16 }).notNull(),
  side: mysqlEnum("side", ["buy", "sell"]).notNull(),
  quantity: double("quantity").notNull(),
  type: varchar("type", { length: 16 }).notNull(),
  status: varchar("status", { length: 32 }).notNull(),
  filledPrice: double("filledPrice"),
  filledQty: double("filledQty"),
  submittedAt: timestamp("submittedAt").defaultNow().notNull(),
  filledAt: timestamp("filledAt"),
  raw: json("raw"),
});

export type StrategyOrder = typeof strategyOrders.$inferSelect;
export type InsertStrategyOrder = typeof strategyOrders.$inferInsert;

/**
 * Per-strategy execution log entry (one row per evaluation).
 */
export const strategyExecutions = mysqlTable("strategyExecutions", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  strategyId: int("strategyId").notNull(),
  evaluatedAt: timestamp("evaluatedAt").defaultNow().notNull(),
  triggered: boolean("triggered").default(false).notNull(),
  // The observed value of the indicator at evaluation time
  observedValue: double("observedValue"),
  threshold: double("threshold"),
  message: text("message"),
  orderId: int("orderId"),
});

export type StrategyExecution = typeof strategyExecutions.$inferSelect;
export type InsertStrategyExecution = typeof strategyExecutions.$inferInsert;

/**
 * Periodic equity snapshots used to render the PnL chart.
 */
export const equitySnapshots = mysqlTable("equitySnapshots", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  equity: double("equity").notNull(),
  cash: double("cash"),
  buyingPower: double("buyingPower"),
  recordedAt: timestamp("recordedAt").defaultNow().notNull(),
});

export type EquitySnapshot = typeof equitySnapshots.$inferSelect;
export type InsertEquitySnapshot = typeof equitySnapshots.$inferInsert;

/**
 * Persisted owner-managed scheduled job UIDs (project-level Heartbeat crons).
 * Single-row table keyed by `name`.
 */
export const scheduledJobs = mysqlTable("scheduledJobs", {
  name: varchar("name", { length: 64 }).primaryKey(),
  taskUid: varchar("taskUid", { length: 65 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
