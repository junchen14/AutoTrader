import DashboardLayout from "@/components/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { trpc } from "@/lib/trpc";
import { classifySession, SESSION_LABEL } from "@/lib/marketSession";
import { ArrowDownRight, ArrowUpRight, Loader2, RefreshCw } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Link } from "wouter";

function formatCurrency(n: number | null | undefined) {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  });
}

function formatPercent(n: number | null | undefined) {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;
}

function StatCard({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "pos" | "neg" | "neutral";
}) {
  const toneClass =
    tone === "pos"
      ? "text-emerald-400"
      : tone === "neg"
        ? "text-red-400"
        : "text-foreground";
  return (
    <Card className="bg-card border-border">
      <CardHeader className="pb-2">
        <CardTitle className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
          {label}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className={`text-2xl font-semibold tabular-nums ${toneClass}`}>{value}</div>
        {hint ? <div className="text-xs text-muted-foreground mt-1">{hint}</div> : null}
      </CardContent>
    </Card>
  );
}

export default function Dashboard() {
  const credsQ = trpc.settings.getCredentials.useQuery();
  const summaryQ = trpc.account.summary.useQuery(undefined, {
    enabled: !!credsQ.data,
    refetchInterval: 30_000,
  });
  const equityQ = trpc.equity.history.useQuery(undefined, {
    enabled: !!credsQ.data,
    refetchInterval: 60_000,
  });
  const clockQ = trpc.account.clock.useQuery(undefined, {
    enabled: !!credsQ.data,
    refetchInterval: 60_000,
  });

  const refresh = () => {
    summaryQ.refetch();
    equityQ.refetch();
  };

  const hasCreds = !!credsQ.data;
  const summary = summaryQ.data;

  return (
    <DashboardLayout>
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Live snapshot of your Alpaca paper trading account.
            </p>
          </div>
          {hasCreds ? (
            <Button
              variant="outline"
              size="sm"
              onClick={refresh}
              disabled={summaryQ.isFetching}
              className="gap-2"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${summaryQ.isFetching ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
          ) : null}
        </div>

        {!hasCreds ? (
          <Card className="border-primary/30 bg-primary/5">
            <CardContent className="py-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <div className="font-medium">No Alpaca credentials configured</div>
                <p className="text-sm text-muted-foreground mt-1">
                  Add your Alpaca paper API key to start tracking your account and running strategies.
                </p>
              </div>
              <Link href="/settings">
                <Button>Go to settings</Button>
              </Link>
            </CardContent>
          </Card>
        ) : null}

        {hasCreds && clockQ.data ? (() => {
          const session = classifySession(new Date(clockQ.data.timestamp), clockQ.data.isOpen);
          const tone =
            session === "open"
              ? "border-emerald-500/30 bg-emerald-500/5"
              : session === "pre" || session === "after"
                ? "border-primary/30 bg-primary/5"
                : "border-border bg-card";
          const dot =
            session === "open"
              ? "bg-emerald-400 animate-pulse"
              : session === "pre" || session === "after"
                ? "bg-primary animate-pulse"
                : "bg-muted-foreground";
          return (
            <Card className={`border ${tone}`}>
              <CardContent className="py-3 flex items-center justify-between gap-3 text-sm flex-wrap">
                <div className="flex items-center gap-2">
                  <span className={`inline-block h-2 w-2 rounded-full ${dot}`} />
                  <span className="font-medium">{SESSION_LABEL[session]}</span>
                  <span className="text-muted-foreground">
                    {clockQ.data.isOpen
                      ? `Closes ${new Date(clockQ.data.nextClose).toLocaleString()}`
                      : `Next open ${new Date(clockQ.data.nextOpen).toLocaleString()}`}
                  </span>
                </div>
                {session !== "open" ? (
                  <span className="text-xs text-muted-foreground">
                    {session === "pre" || session === "after"
                      ? "Enable extended hours per-strategy to submit limit orders during this session."
                      : "Day market orders queue and route at next open."}
                  </span>
                ) : null}
              </CardContent>
            </Card>
          );
        })() : null}

        {hasCreds && summaryQ.isLoading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading account…
          </div>
        ) : null}

        {hasCreds && summaryQ.error ? (
          <Card className="border-destructive/40 bg-destructive/5">
            <CardContent className="py-4 text-sm text-destructive">
              Could not reach Alpaca: {summaryQ.error.message}
            </CardContent>
          </Card>
        ) : null}

        {summary ? (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard label="Equity" value={formatCurrency(summary.equity)} />
              <StatCard
                label="Today PnL"
                value={formatCurrency(summary.todayPnL)}
                hint={formatPercent(summary.todayPnLPercent)}
                tone={summary.todayPnL >= 0 ? "pos" : "neg"}
              />
              <StatCard label="Buying Power" value={formatCurrency(summary.buyingPower)} />
              <StatCard label="Cash" value={formatCurrency(summary.cash)} />
            </div>

            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-base">Equity curve</CardTitle>
              </CardHeader>
              <CardContent>
                {equityQ.data && equityQ.data.length > 1 ? (
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={equityQ.data.map((p) => ({
                        ts: new Date(p.recordedAt).getTime(),
                        equity: p.equity,
                      }))}>
                        <defs>
                          <linearGradient id="eqGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="var(--color-chart-1)" stopOpacity={0.5} />
                            <stop offset="100%" stopColor="var(--color-chart-1)" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                        <XAxis
                          dataKey="ts"
                          tickFormatter={(v) => new Date(v).toLocaleDateString()}
                          stroke="var(--color-muted-foreground)"
                          fontSize={12}
                        />
                        <YAxis
                          stroke="var(--color-muted-foreground)"
                          fontSize={12}
                          tickFormatter={(v) => `$${Number(v).toLocaleString()}`}
                          domain={["auto", "auto"]}
                        />
                        <Tooltip
                          contentStyle={{
                            background: "var(--color-popover)",
                            border: "1px solid var(--color-border)",
                            borderRadius: 6,
                            color: "var(--color-foreground)",
                            fontSize: 12,
                          }}
                          labelFormatter={(v) => new Date(Number(v)).toLocaleString()}
                          formatter={(v: number) => [formatCurrency(v), "Equity"]}
                        />
                        <Area
                          type="monotone"
                          dataKey="equity"
                          stroke="var(--color-chart-1)"
                          strokeWidth={2}
                          fill="url(#eqGrad)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="text-sm text-muted-foreground py-12 text-center">
                    Equity history will appear here as snapshots accumulate.
                  </div>
                )}
              </CardContent>
            </Card>

            {summary.positionsError ? (
              <Card className="border-destructive/40 bg-destructive/5">
                <CardContent className="py-3 text-sm text-destructive">
                  Could not load positions: {summary.positionsError}
                </CardContent>
              </Card>
            ) : null}

            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-base">Stock positions</CardTitle>
              </CardHeader>
              <CardContent>
                {summary.stocks.length === 0 ? (
                  <div className="text-sm text-muted-foreground py-4">
                    No open stock positions.
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Symbol</TableHead>
                        <TableHead className="text-right">Qty</TableHead>
                        <TableHead className="text-right">Avg Entry</TableHead>
                        <TableHead className="text-right">Last</TableHead>
                        <TableHead className="text-right">Market Value</TableHead>
                        <TableHead className="text-right">Unrealized PnL</TableHead>
                        <TableHead className="text-right">Today</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {summary.stocks.map((p) => (
                        <TableRow key={p.symbol}>
                          <TableCell className="font-medium">{p.symbol}</TableCell>
                          <TableCell className="text-right tabular-nums">{p.qty}</TableCell>
                          <TableCell className="text-right tabular-nums">{formatCurrency(p.avgEntry)}</TableCell>
                          <TableCell className="text-right tabular-nums">{formatCurrency(p.currentPrice)}</TableCell>
                          <TableCell className="text-right tabular-nums">{formatCurrency(p.marketValue)}</TableCell>
                          <TableCell className={`text-right tabular-nums ${p.unrealizedPL >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                            <span className="inline-flex items-center gap-1 justify-end">
                              {p.unrealizedPL >= 0 ? (
                                <ArrowUpRight className="h-3 w-3" />
                              ) : (
                                <ArrowDownRight className="h-3 w-3" />
                              )}
                              {formatCurrency(p.unrealizedPL)} ({formatPercent(p.unrealizedPLPercent)})
                            </span>
                          </TableCell>
                          <TableCell className={`text-right tabular-nums ${p.changeToday >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                            {formatPercent(p.changeToday)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-base">Options positions</CardTitle>
              </CardHeader>
              <CardContent>
                {summary.options.length === 0 ? (
                  <div className="text-sm text-muted-foreground py-4">
                    No open options positions.
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Contract</TableHead>
                        <TableHead>Underlying</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead className="text-right">Strike</TableHead>
                        <TableHead>Expiry</TableHead>
                        <TableHead className="text-right">Qty</TableHead>
                        <TableHead className="text-right">Avg Entry</TableHead>
                        <TableHead className="text-right">Last</TableHead>
                        <TableHead className="text-right">Market Value</TableHead>
                        <TableHead className="text-right">Unrealized PnL</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {summary.options.map((p) => (
                        <TableRow key={p.symbol}>
                          <TableCell className="font-mono text-xs">{p.symbol}</TableCell>
                          <TableCell className="font-medium">{p.underlying}</TableCell>
                          <TableCell>
                            <span
                              className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${
                                p.optionType === "call"
                                  ? "bg-emerald-500/15 text-emerald-400"
                                  : "bg-red-500/15 text-red-400"
                              }`}
                            >
                              {p.optionType.toUpperCase()}
                            </span>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{formatCurrency(p.strike)}</TableCell>
                          <TableCell className="tabular-nums">{p.expiry}</TableCell>
                          <TableCell className="text-right tabular-nums">{p.qty}</TableCell>
                          <TableCell className="text-right tabular-nums">{formatCurrency(p.avgEntry)}</TableCell>
                          <TableCell className="text-right tabular-nums">{formatCurrency(p.currentPrice)}</TableCell>
                          <TableCell className="text-right tabular-nums">{formatCurrency(p.marketValue)}</TableCell>
                          <TableCell className={`text-right tabular-nums ${p.unrealizedPL >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                            <span className="inline-flex items-center gap-1 justify-end">
                              {p.unrealizedPL >= 0 ? (
                                <ArrowUpRight className="h-3 w-3" />
                              ) : (
                                <ArrowDownRight className="h-3 w-3" />
                              )}
                              {formatCurrency(p.unrealizedPL)} ({formatPercent(p.unrealizedPLPercent)})
                            </span>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </>
        ) : null}
      </div>
    </DashboardLayout>
  );
}
