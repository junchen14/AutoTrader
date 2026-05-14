import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { getLoginUrl } from "@/const";
import { ArrowRight, BarChart3, Bot, Zap } from "lucide-react";
import { useEffect } from "react";
import { useLocation } from "wouter";

/**
 * Public landing page. If the user is already signed in, redirect to /dashboard.
 */
export default function Home() {
  const { user, loading, isAuthenticated } = useAuth();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (!loading && isAuthenticated) {
      setLocation("/dashboard");
    }
  }, [loading, isAuthenticated, setLocation]);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <header className="container max-w-6xl mx-auto py-6 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-md bg-primary/15 border border-primary/30 grid place-items-center">
            <Bot className="h-4 w-4 text-primary" />
          </div>
          <span className="font-semibold tracking-tight">Alpaca AI Trader</span>
        </div>
        <div className="flex items-center gap-3">
          {!isAuthenticated ? (
            <Button
              onClick={() => (window.location.href = getLoginUrl())}
              size="sm"
            >
              Sign in
            </Button>
          ) : (
            <Button onClick={() => setLocation("/dashboard")} size="sm">
              Open dashboard
            </Button>
          )}
        </div>
      </header>

      <main className="flex-1">
        <section className="container max-w-6xl mx-auto py-20 md:py-28">
          <div className="max-w-3xl">
            <span className="inline-flex items-center rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
              Paper trading · Powered by Alpaca + LLM
            </span>
            <h1 className="mt-6 text-4xl md:text-6xl font-semibold tracking-tight leading-[1.05]">
              Describe a trading idea.
              <br />
              <span className="text-primary">We turn it into automation.</span>
            </h1>
            <p className="mt-6 text-lg text-muted-foreground max-w-2xl">
              Connect your Alpaca paper account, write a strategy in plain English,
              and let the engine evaluate market data and place orders for you —
              continuously, hands-free.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              {isAuthenticated ? (
                <Button size="lg" onClick={() => setLocation("/dashboard")}>
                  Open dashboard
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              ) : (
                <Button
                  size="lg"
                  onClick={() => (window.location.href = getLoginUrl())}
                >
                  Get started
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              )}
              <a
                href="https://alpaca.markets/"
                target="_blank"
                rel="noreferrer"
                className="text-sm text-muted-foreground hover:text-foreground transition-colors underline-offset-4 hover:underline"
              >
                Need an Alpaca paper account? →
              </a>
            </div>
          </div>
        </section>

        <section className="container max-w-6xl mx-auto pb-24 grid md:grid-cols-3 gap-4">
          {[
            {
              icon: Bot,
              title: "Natural-language strategies",
              body: "Type an idea like \"Buy 1 AAPL when RSI < 30\" — an LLM converts it into a strict, structured rule.",
            },
            {
              icon: Zap,
              title: "Hands-free execution",
              body: "A scheduled engine evaluates every active strategy against live Alpaca data and places paper orders automatically.",
            },
            {
              icon: BarChart3,
              title: "Live portfolio insights",
              body: "Track equity, positions, today's PnL, order history, and a Recharts equity curve — all in one dark dashboard.",
            },
          ].map((f) => (
            <div
              key={f.title}
              className="rounded-lg border border-border bg-card p-6 transition-colors hover:border-primary/40"
            >
              <div className="h-9 w-9 rounded-md bg-primary/15 border border-primary/30 grid place-items-center">
                <f.icon className="h-4 w-4 text-primary" />
              </div>
              <h3 className="mt-4 font-semibold tracking-tight">{f.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{f.body}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="container max-w-6xl mx-auto py-6 text-xs text-muted-foreground flex items-center justify-between">
          <span>Paper trading only. Not investment advice.</span>
          <span>{user?.name ? `Signed in as ${user.name}` : "v1.0"}</span>
        </div>
      </footer>
    </div>
  );
}
