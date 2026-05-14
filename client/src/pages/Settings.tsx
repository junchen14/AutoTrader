import DashboardLayout from "@/components/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/lib/trpc";
import { CheckCircle2, KeyRound, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export default function Settings() {
  const credsQ = trpc.settings.getCredentials.useQuery();
  const utils = trpc.useUtils();
  const saveMut = trpc.settings.saveCredentials.useMutation();
  const testMut = trpc.settings.testConnection.useMutation();
  const deleteMut = trpc.settings.deleteCredentials.useMutation();

  const [keyId, setKeyId] = useState("");
  const [secret, setSecret] = useState("");
  const [baseUrl, setBaseUrl] = useState("https://paper-api.alpaca.markets");

  const handleSave = async () => {
    if (!keyId || !secret) {
      toast.error("Please fill in both fields");
      return;
    }
    try {
      await saveMut.mutateAsync({ keyId: keyId.trim(), secret: secret.trim(), baseUrl });
      toast.success("Credentials saved and verified.");
      setKeyId("");
      setSecret("");
      utils.settings.getCredentials.invalidate();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const handleTest = async () => {
    try {
      const result = await testMut.mutateAsync();
      toast.success(`Connected. Account status: ${result.accountStatus}`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const handleDelete = async () => {
    if (!confirm("Remove your saved Alpaca credentials?")) return;
    try {
      await deleteMut.mutateAsync();
      toast.success("Credentials removed.");
      utils.settings.getCredentials.invalidate();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const existing = credsQ.data;

  return (
    <DashboardLayout>
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Connect your Alpaca paper trading account. Keys are encrypted at rest.
          </p>
        </div>

        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="h-4 w-4 text-primary" /> Alpaca API credentials
            </CardTitle>
            <CardDescription>
              Generate a Paper Trading key pair from{" "}
              <a
                href="https://app.alpaca.markets/paper/dashboard/overview"
                target="_blank"
                rel="noreferrer"
                className="text-primary underline-offset-4 hover:underline"
              >
                app.alpaca.markets
              </a>{" "}
              and paste them below.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {existing ? (
              <div className="flex items-center justify-between rounded-md border border-emerald-500/30 bg-emerald-500/5 px-3 py-2 text-sm">
                <span className="flex items-center gap-2 text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  Credentials configured (key ending in {existing.keyHint ?? "••••"})
                </span>
                <span className="text-xs text-muted-foreground">
                  {existing.lastVerifiedAt
                    ? `verified ${new Date(existing.lastVerifiedAt).toLocaleString()}`
                    : ""}
                </span>
              </div>
            ) : (
              <div className="rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-sm text-amber-400">
                No credentials saved yet.
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="keyId">API Key ID</Label>
              <Input
                id="keyId"
                value={keyId}
                onChange={(e) => setKeyId(e.target.value)}
                placeholder="PKxxxxxxxxxxxxxxxxx"
                autoComplete="off"
                spellCheck={false}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="secret">API Secret Key</Label>
              <Input
                id="secret"
                type="password"
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                placeholder="••••••••••••••••••••••••••••"
                autoComplete="new-password"
                spellCheck={false}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="baseUrl">Base URL</Label>
              <Input
                id="baseUrl"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                spellCheck={false}
              />
              <p className="text-xs text-muted-foreground">
                Default is the Alpaca paper trading endpoint. Only change this if you know what you are doing.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <Button onClick={handleSave} disabled={saveMut.isPending}>
                {saveMut.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Saving…
                  </>
                ) : (
                  "Save credentials"
                )}
              </Button>
              {existing ? (
                <>
                  <Button variant="secondary" onClick={handleTest} disabled={testMut.isPending}>
                    {testMut.isPending ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Testing…
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="h-4 w-4 mr-2" /> Test connection
                      </>
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    onClick={handleDelete}
                    disabled={deleteMut.isPending}
                  >
                    <Trash2 className="h-4 w-4 mr-2" /> Remove
                  </Button>
                </>
              ) : null}
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="text-base">How automated trading works</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground space-y-2">
            <p>
              Once your keys are saved, every <strong>active</strong> strategy is evaluated by our scheduled engine
              at a regular interval. When the conditions for a rule are met, a market paper order is placed via
              your Alpaca paper account.
            </p>
            <p>
              Strategies have a built-in cooldown to prevent rapid re-entry. You can pause a strategy at any time
              from the Strategies page.
            </p>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
