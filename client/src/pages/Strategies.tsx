import DashboardLayout from "@/components/DashboardLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { Loader2, Play, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

type StrategyStatus = "active" | "paused" | "stopped";

const STATUS_TONE: Record<StrategyStatus, string> = {
  active: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
  paused: "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
  stopped: "bg-muted text-muted-foreground border-border",
};

function StatusBadge({ status }: { status: StrategyStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium capitalize ${STATUS_TONE[status]}`}
    >
      {status}
    </span>
  );
}

function CreateStrategyDialog({ onCreated }: { onCreated: () => void }) {
  const [open, setOpen] = useState(false);
  const [idea, setIdea] = useState("");
  const [activate, setActivate] = useState(false);
  const [extendedHours, setExtendedHours] = useState(false);
  const [preview, setPreview] = useState<{
    name: string;
    description: string;
    rule: Record<string, unknown>;
  } | null>(null);

  const previewMut = trpc.strategies.preview.useMutation();
  const createMut = trpc.strategies.create.useMutation();

  const reset = () => {
    setIdea("");
    setActivate(false);
    setExtendedHours(false);
    setPreview(null);
    previewMut.reset();
    createMut.reset();
  };

  const handlePreview = async () => {
    if (idea.trim().length < 4) {
      toast.error("Please describe your idea in a bit more detail.");
      return;
    }
    try {
      const result = await previewMut.mutateAsync({ ideaText: idea.trim() });
      setPreview(result);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const handleCreate = async () => {
    if (!preview) return;
    try {
      await createMut.mutateAsync({
        ideaText: idea.trim(),
        name: preview.name,
        description: preview.description,
        rule: preview.rule,
        activate,
        extendedHours,
      });
      toast.success("Strategy created");
      setOpen(false);
      reset();
      onCreated();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4 mr-1" /> New strategy
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Create a strategy</DialogTitle>
          <DialogDescription>
            Describe your trading idea in plain English. The AI will translate it into a
            structured rule before saving.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="idea">Trading idea</Label>
            <Textarea
              id="idea"
              rows={4}
              placeholder='e.g. "Buy 1 share of AAPL when its 14-day RSI drops below 30"'
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
            />
          </div>

          {!preview ? (
            <Button
              onClick={handlePreview}
              disabled={previewMut.isPending}
              variant="secondary"
              className="w-full"
            >
              {previewMut.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Translating idea…
                </>
              ) : (
                "Translate to structured rule"
              )}
            </Button>
          ) : (
            <Card className="bg-muted/30 border-primary/30">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">{preview.name}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground">{preview.description}</p>
                <pre className="text-xs bg-background border border-border rounded p-3 overflow-x-auto font-mono">
{JSON.stringify(preview.rule, null, 2)}
                </pre>
                <div className="flex items-center gap-2">
                  <Switch id="activate" checked={activate} onCheckedChange={setActivate} />
                  <Label htmlFor="activate" className="text-sm">
                    Activate immediately
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    id="extendedHours"
                    checked={extendedHours}
                    onCheckedChange={setExtendedHours}
                  />
                  <Label htmlFor="extendedHours" className="text-sm">
                    Allow extended hours (uses limit orders pre/post market)
                  </Label>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        <DialogFooter>
          {preview ? (
            <>
              <Button variant="ghost" onClick={() => setPreview(null)}>
                Back
              </Button>
              <Button onClick={handleCreate} disabled={createMut.isPending}>
                {createMut.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Saving…
                  </>
                ) : (
                  "Create strategy"
                )}
              </Button>
            </>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ExecutionsPanel({ strategyId }: { strategyId: number }) {
  const execs = trpc.strategies.executions.useQuery(
    { strategyId, limit: 25 },
    { refetchInterval: 30_000 },
  );
  if (execs.isLoading) {
    return <div className="text-xs text-muted-foreground">Loading log…</div>;
  }
  const rows = execs.data ?? [];
  if (rows.length === 0) {
    return (
      <div className="text-xs text-muted-foreground py-2">
        No evaluations yet — strategies run on a schedule once activated.
      </div>
    );
  }
  return (
    <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
      {rows.map((r) => (
        <div
          key={r.id}
          className={`text-xs border rounded-md px-3 py-2 flex items-start gap-3 ${
            r.triggered
              ? "border-primary/40 bg-primary/5"
              : "border-border bg-background"
          }`}
        >
          <span className="text-muted-foreground tabular-nums whitespace-nowrap">
            {new Date(r.evaluatedAt).toLocaleString()}
          </span>
          <span className={r.triggered ? "text-primary font-medium" : "text-foreground"}>
            {r.message}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function Strategies() {
  const list = trpc.strategies.list.useQuery();
  const setStatus = trpc.strategies.setStatus.useMutation();
  const setExt = trpc.strategies.setExtendedHours.useMutation();
  const del = trpc.strategies.delete.useMutation();
  const utils = trpc.useUtils();

  const [expanded, setExpanded] = useState<number | null>(null);

  const handleToggle = async (id: number, current: StrategyStatus) => {
    const next: StrategyStatus = current === "active" ? "paused" : "active";
    try {
      await setStatus.mutateAsync({ id, status: next });
      utils.strategies.list.invalidate();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const handleStop = async (id: number) => {
    try {
      await setStatus.mutateAsync({ id, status: "stopped" });
      utils.strategies.list.invalidate();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Delete this strategy? Past orders and logs will remain.")) return;
    try {
      await del.mutateAsync({ id });
      utils.strategies.list.invalidate();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <DashboardLayout>
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex items-end justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Strategies</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Natural-language rules evaluated by the engine on a schedule.
            </p>
          </div>
          <CreateStrategyDialog onCreated={() => utils.strategies.list.invalidate()} />
        </div>

        {list.isLoading ? (
          <div className="text-sm text-muted-foreground flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading strategies…
          </div>
        ) : null}

        {list.data && list.data.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="py-12 flex flex-col items-center text-center gap-3">
              <div className="h-10 w-10 rounded-full border border-primary/30 bg-primary/10 grid place-items-center">
                <Play className="h-4 w-4 text-primary" />
              </div>
              <div>
                <div className="font-medium">No strategies yet</div>
                <p className="text-sm text-muted-foreground mt-1 max-w-sm">
                  Create your first strategy by describing what you want to trade in plain English.
                </p>
              </div>
            </CardContent>
          </Card>
        ) : null}

        <div className="grid gap-4">
          {(list.data ?? []).map((s) => {
            const rule = (s.rule ?? {}) as Record<string, unknown>;
            const isOpen = expanded === s.id;
            const status = s.status as StrategyStatus;
            return (
              <Card key={s.id} className="bg-card border-border">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <CardTitle className="text-base">{s.name}</CardTitle>
                        <StatusBadge status={status} />
                        {rule.symbol ? (
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {String(rule.symbol)}
                          </Badge>
                        ) : null}
                        {s.extendedHours ? (
                          <Badge variant="outline" className="text-[10px] border-primary/40 text-primary">
                            EXT HOURS
                          </Badge>
                        ) : null}
                      </div>
                      {s.description ? (
                        <p className="text-sm text-muted-foreground">{s.description}</p>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Switch
                          checked={status === "active"}
                          onCheckedChange={() => handleToggle(s.id, status)}
                          disabled={status === "stopped"}
                        />
                        <span>{status === "active" ? "On" : "Off"}</span>
                      </div>
                      {status !== "stopped" ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleStop(s.id)}
                          title="Stop"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        onClick={() => handleDelete(s.id)}
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
                    {(["symbol", "indicator", "condition", "threshold", "action", "quantity"] as const).map(
                      (k) => (
                        <div
                          key={k}
                          className="rounded-md border border-border bg-background px-2.5 py-1.5"
                        >
                          <div className="text-muted-foreground uppercase tracking-wider text-[10px]">
                            {k}
                          </div>
                          <div className="font-mono mt-0.5 truncate">
                            {String(rule[k] ?? "—")}
                          </div>
                        </div>
                      ),
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <button
                      className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                      onClick={() => setExpanded(isOpen ? null : s.id)}
                    >
                      {isOpen ? "Hide execution log" : "Show execution log"}
                    </button>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Switch
                        checked={!!s.extendedHours}
                        onCheckedChange={async (v) => {
                          try {
                            await setExt.mutateAsync({ id: s.id, extendedHours: v });
                            utils.strategies.list.invalidate();
                          } catch (e) {
                            toast.error((e as Error).message);
                          }
                        }}
                        disabled={status === "stopped"}
                      />
                      <span>Extended hours</span>
                    </div>
                  </div>
                  {isOpen ? <ExecutionsPanel strategyId={s.id} /> : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </DashboardLayout>
  );
}
