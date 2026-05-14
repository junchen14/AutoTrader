import DashboardLayout from "@/components/DashboardLayout";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { Loader2, RefreshCw } from "lucide-react";

const STATUS_TONE: Record<string, string> = {
  filled: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  partially_filled: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  new: "bg-primary/15 text-primary border-primary/30",
  accepted: "bg-primary/15 text-primary border-primary/30",
  pending_new: "bg-primary/15 text-primary border-primary/30",
  canceled: "bg-muted text-muted-foreground border-border",
  rejected: "bg-destructive/15 text-destructive border-destructive/30",
  expired: "bg-muted text-muted-foreground border-border",
};

function StatusPill({ status }: { status: string }) {
  const tone = STATUS_TONE[status.toLowerCase()] ?? "bg-muted text-muted-foreground border-border";
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${tone}`}>
      {status}
    </span>
  );
}

function fmtCurrency(n: number | null | undefined) {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 4 });
}

export default function Orders() {
  const orders = trpc.orders.list.useQuery(undefined, { refetchInterval: 30_000 });

  return (
    <DashboardLayout>
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex items-end justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Orders</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Every order placed by your strategies, newest first. Open orders
              are auto-synced with Alpaca on each refresh.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => orders.refetch()}
            disabled={orders.isFetching}
          >
            <RefreshCw
              className={`h-4 w-4 mr-1 ${orders.isFetching ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
        </div>

        {orders.isLoading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading orders…
          </div>
        ) : null}

        {orders.data && orders.data.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              No orders placed yet. Activate a strategy to start trading.
            </CardContent>
          </Card>
        ) : null}

        {orders.data && orders.data.length > 0 ? (
          <Card className="bg-card border-border">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Status</TableHead>
                    <TableHead>Symbol</TableHead>
                    <TableHead>Side</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Fill Price</TableHead>
                    <TableHead>Strategy</TableHead>
                    <TableHead className="text-right">Submitted</TableHead>
                    <TableHead className="text-right">Filled</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.data.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell>
                        <StatusPill status={o.status} />
                      </TableCell>
                      <TableCell className="font-medium">{o.symbol}</TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            o.side === "buy"
                              ? "text-emerald-400 border-emerald-500/30"
                              : "text-red-400 border-red-500/30"
                          }
                        >
                          {o.side}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{o.quantity}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {fmtCurrency(o.filledPrice)}
                      </TableCell>
                      <TableCell className="text-muted-foreground">{o.strategyName}</TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">
                        {new Date(o.submittedAt).toLocaleString()}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">
                        {o.filledAt ? new Date(o.filledAt).toLocaleString() : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </DashboardLayout>
  );
}
