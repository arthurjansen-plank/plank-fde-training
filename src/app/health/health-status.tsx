import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { Health } from "@/lib/health";

// The /health page's content: one banner (all up, or database unreachable),
// a card each for the app, the database and the deployed commit, and the
// commands that run the same check from a terminal.

type HealthStatusProps = {
  health: Health;
  // The address this app answers on, for the curl example.
  baseUrl: string;
  // When the check ran, as an ISO date.
  checkedAt: string;
};

const ENVIRONMENT_LABELS: Record<Health["environment"], string> = {
  production: "Production",
  preview: "Preview",
  development: "Development",
  test: "Test",
};

export function HealthStatus({
  health,
  baseUrl,
  checkedAt,
}: HealthStatusProps) {
  const up = health.httpStatus === 200;
  const time = checkedAt.slice(11, 19); // HH:MM:SS, in UTC

  return (
    <div className="flex flex-col gap-6">
      <section
        data-state={up ? "up" : "down"}
        className={cn(
          "flex flex-wrap items-center gap-5 rounded-xl border p-6",
          up
            ? "border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/40"
            : "border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/40",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "flex size-12 items-center justify-center rounded-full",
            up
              ? "bg-emerald-100 dark:bg-emerald-900"
              : "bg-red-100 dark:bg-red-900",
          )}
        >
          <span
            className={cn(
              "size-5 rounded-full",
              up ? "animate-pulse bg-emerald-500" : "bg-red-500",
            )}
          />
        </span>
        <div className="flex-1 space-y-1">
          <h2 className="text-xl font-semibold">
            {up ? "All systems operational" : "Database unreachable"}
          </h2>
          <p className="text-sm text-muted-foreground">
            {up
              ? "The app and its database answered just now."
              : "The app is up, but select 1 failed. Requests can't load."}
          </p>
        </div>
        <span
          className={cn(
            "rounded-full px-3 py-1 font-mono text-sm font-semibold text-white",
            up ? "bg-emerald-600" : "bg-red-600",
          )}
        >
          {up ? "200 OK" : "503"}
        </span>
      </section>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard title="App" badge="Up" good>
          <p className="text-2xl font-semibold">
            {ENVIRONMENT_LABELS[health.environment]}
          </p>
          <p className="text-sm text-muted-foreground">Answering requests</p>
        </StatCard>
        <StatCard
          title="Database"
          badge={up ? "Reachable" : "Unreachable"}
          good={up}
        >
          <p className="text-2xl font-semibold tabular-nums">
            {up ? `${health.databaseMs} ms` : "—"}
          </p>
          <p className="text-sm text-muted-foreground">
            {up ? (
              <>
                <code className="font-mono">select 1</code> answered
              </>
            ) : (
              "No answer · the reason is in the server logs"
            )}
          </p>
        </StatCard>
        <StatCard title="Deployed commit" badge="main">
          <p className="font-mono text-2xl font-semibold">
            {health.body.commit}
          </p>
          <p className="text-sm text-muted-foreground">Checked at {time} UTC</p>
        </StatCard>
      </div>

      <section className="space-y-3">
        <h2 className="font-semibold">From the terminal</h2>
        <div className="overflow-hidden rounded-xl border border-zinc-800">
          <div className="flex items-center gap-2 bg-zinc-800 px-4 py-2.5">
            <span className="size-2.5 rounded-full bg-red-500" />
            <span className="size-2.5 rounded-full bg-amber-500" />
            <span className="size-2.5 rounded-full bg-emerald-500" />
            <span className="ml-2 font-mono text-xs text-zinc-400">zsh</span>
          </div>
          <pre className="overflow-x-auto bg-zinc-950 px-5 py-4 font-mono text-sm leading-7 text-zinc-200">
            <Command comment="in the repo: one line, exit code 1 if not 200">
              npm run health
            </Command>
            <Command comment="any deployment">
              {`npm run health -- --url ${baseUrl}`}
            </Command>
            <Command comment="no repo needed">
              {`curl -s ${baseUrl}/api/health`}
            </Command>
            <span className="text-zinc-400">{JSON.stringify(health.body)}</span>
          </pre>
        </div>
      </section>
    </div>
  );
}

function StatCard({
  title,
  badge,
  good,
  children,
}: {
  title: string;
  badge: string;
  good?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Card data-card={title}>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {title}
        </CardTitle>
        <Badge
          variant={
            good === undefined ? "secondary" : good ? "default" : "destructive"
          }
          className={cn(
            good &&
              "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-100",
          )}
        >
          {badge}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-1">{children}</CardContent>
    </Card>
  );
}

function Command({
  children,
  comment,
}: {
  children: React.ReactNode;
  comment: string;
}) {
  return (
    <span className="block">
      <span className="text-emerald-400">❯ </span>
      {children}
      <span className="text-zinc-500">{`  # ${comment}`}</span>
    </span>
  );
}
