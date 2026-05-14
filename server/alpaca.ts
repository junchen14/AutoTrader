/**
 * Minimal Alpaca REST client for paper trading.
 * Supports: account, positions, orders (list/place/cancel), latest trade, bars.
 *
 * Uses native fetch (Node 20+).
 * Trading API base: https://paper-api.alpaca.markets (or live)
 * Market data API base: https://data.alpaca.markets (always)
 */

const DATA_BASE = "https://data.alpaca.markets";

export type AlpacaAuth = {
  keyId: string;
  secret: string;
  tradingBase: string; // e.g. https://paper-api.alpaca.markets
};

function authHeaders(auth: AlpacaAuth): Record<string, string> {
  return {
    "APCA-API-KEY-ID": auth.keyId,
    "APCA-API-SECRET-KEY": auth.secret,
    "Content-Type": "application/json",
  };
}

async function request<T>(url: string, auth: AlpacaAuth, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...authHeaders(auth),
      ...(init?.headers as Record<string, string> | undefined),
    },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Alpaca API ${res.status} ${res.statusText}: ${body}`);
  }
  // 204 no-content (e.g. DELETE order)
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export type AlpacaAccount = {
  id: string;
  status: string;
  currency: string;
  cash: string;
  equity: string;
  buying_power: string;
  portfolio_value: string;
  last_equity: string;
  pattern_day_trader: boolean;
};

export async function getAccount(auth: AlpacaAuth): Promise<AlpacaAccount> {
  return request<AlpacaAccount>(`${auth.tradingBase}/v2/account`, auth);
}

export type AlpacaPosition = {
  asset_id: string;
  symbol: string;
  qty: string;
  avg_entry_price: string;
  side: "long" | "short";
  market_value: string;
  current_price: string;
  unrealized_pl: string;
  unrealized_plpc: string;
  change_today: string;
};

export async function getPositions(auth: AlpacaAuth): Promise<AlpacaPosition[]> {
  return request<AlpacaPosition[]>(`${auth.tradingBase}/v2/positions`, auth);
}

export type AlpacaOrder = {
  id: string;
  client_order_id: string;
  symbol: string;
  qty: string;
  filled_qty: string;
  side: "buy" | "sell";
  type: string;
  time_in_force: string;
  status: string;
  filled_avg_price: string | null;
  submitted_at: string;
  filled_at: string | null;
  created_at: string;
};

export async function listOrders(
  auth: AlpacaAuth,
  params: { status?: "open" | "closed" | "all"; limit?: number } = {}
): Promise<AlpacaOrder[]> {
  const url = new URL(`${auth.tradingBase}/v2/orders`);
  if (params.status) url.searchParams.set("status", params.status);
  url.searchParams.set("limit", String(params.limit ?? 100));
  url.searchParams.set("direction", "desc");
  return request<AlpacaOrder[]>(url.toString(), auth);
}

export async function placeMarketOrder(
  auth: AlpacaAuth,
  args: { symbol: string; qty: number; side: "buy" | "sell" }
): Promise<AlpacaOrder> {
  return request<AlpacaOrder>(`${auth.tradingBase}/v2/orders`, auth, {
    method: "POST",
    body: JSON.stringify({
      symbol: args.symbol,
      qty: args.qty,
      side: args.side,
      type: "market",
      time_in_force: "day",
    }),
  });
}

/**
 * Place an order with optional extended-hours support.
 * Alpaca rejects MARKET orders outside RTH; for extended hours we must use a LIMIT order.
 * When extendedHours=true and limitPrice is provided, submits a marketable limit order with TIF=day+extended_hours.
 */
export async function placeOrder(
  auth: AlpacaAuth,
  args: {
    symbol: string;
    qty: number;
    side: "buy" | "sell";
    extendedHours?: boolean;
    limitPrice?: number;
  }
): Promise<AlpacaOrder> {
  const useLimit = args.extendedHours === true || args.limitPrice !== undefined;
  const body: Record<string, unknown> = {
    symbol: args.symbol,
    qty: args.qty,
    side: args.side,
    type: useLimit ? "limit" : "market",
    time_in_force: "day",
  };
  if (useLimit) {
    body.limit_price = args.limitPrice;
    if (args.extendedHours) body.extended_hours = true;
  }
  return request<AlpacaOrder>(`${auth.tradingBase}/v2/orders`, auth, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function getOrder(auth: AlpacaAuth, orderId: string): Promise<AlpacaOrder> {
  return request<AlpacaOrder>(`${auth.tradingBase}/v2/orders/${orderId}`, auth);
}

export type AlpacaClock = {
  timestamp: string;
  is_open: boolean;
  next_open: string;
  next_close: string;
};

export async function getClock(auth: AlpacaAuth): Promise<AlpacaClock> {
  return request<AlpacaClock>(`${auth.tradingBase}/v2/clock`, auth);
}

export async function cancelOrder(auth: AlpacaAuth, orderId: string): Promise<void> {
  await request<void>(`${auth.tradingBase}/v2/orders/${orderId}`, auth, {
    method: "DELETE",
  });
}

export type LatestTrade = {
  trade: { p: number; s: number; t: string };
  symbol: string;
};

export async function getLatestTrade(auth: AlpacaAuth, symbol: string): Promise<number> {
  const url = `${DATA_BASE}/v2/stocks/${encodeURIComponent(symbol)}/trades/latest?feed=iex`;
  const data = await request<LatestTrade>(url, auth);
  return data.trade.p;
}

export type BarsResponse = {
  bars: Array<{ t: string; o: number; h: number; l: number; c: number; v: number }>;
  symbol: string;
  next_page_token: string | null;
};

/**
 * Fetch recent bars for indicator calculations.
 * timeframe e.g. "1Min", "5Min", "1Day"
 */
export async function getBars(
  auth: AlpacaAuth,
  symbol: string,
  opts: { timeframe?: string; limit?: number } = {}
): Promise<Array<{ t: string; o: number; h: number; l: number; c: number; v: number }>> {
  const url = new URL(`${DATA_BASE}/v2/stocks/${encodeURIComponent(symbol)}/bars`);
  url.searchParams.set("timeframe", opts.timeframe ?? "1Day");
  url.searchParams.set("limit", String(opts.limit ?? 50));
  url.searchParams.set("feed", "iex");
  url.searchParams.set("adjustment", "raw");
  const data = await request<BarsResponse>(url.toString(), auth);
  return data.bars ?? [];
}

export async function verifyCredentials(auth: AlpacaAuth): Promise<AlpacaAccount> {
  return getAccount(auth);
}
