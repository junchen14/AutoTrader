import type { Request, Response } from "express";
import { sdk } from "./_core/sdk";
import { runAllActiveStrategies, snapshotAllEquity } from "./strategyEngine";

/**
 * Heartbeat callback: evaluates every active strategy across all users,
 * placing orders when conditions are met.
 *
 * Scheduled to run frequently (typically every 1-5 minutes) by a project-level
 * Heartbeat job created out-of-band by the project owner.
 *
 * Auth: requires `user.isCron === true` from sdk.authenticateRequest.
 */
export async function runStrategiesHandler(req: Request, res: Response): Promise<void> {
  try {
    const user = await sdk.authenticateRequest(req);
    if (!user.isCron) {
      res.status(403).json({ error: "cron-only" });
      return;
    }
    const result = await runAllActiveStrategies();
    res.json({ ok: true, ...result });
  } catch (error) {
    const err = error as Error;
    res.status(500).json({
      error: err.message,
      stack: err.stack,
      context: { url: req.originalUrl },
      timestamp: new Date().toISOString(),
    });
  }
}

/**
 * Heartbeat callback: take an equity snapshot for every user with credentials.
 * Used to render the PnL chart over time.
 */
export async function snapshotEquityHandler(req: Request, res: Response): Promise<void> {
  try {
    const user = await sdk.authenticateRequest(req);
    if (!user.isCron) {
      res.status(403).json({ error: "cron-only" });
      return;
    }
    const result = await snapshotAllEquity();
    res.json({ ok: true, ...result });
  } catch (error) {
    const err = error as Error;
    res.status(500).json({
      error: err.message,
      stack: err.stack,
      context: { url: req.originalUrl },
      timestamp: new Date().toISOString(),
    });
  }
}
