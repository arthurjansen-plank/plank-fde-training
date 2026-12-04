import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { cn } from "cn";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { config, type Environment } from "@/lib/config";
import {
  getDeployments,
  isInProgress,
  type Deployment,
  type DeploymentState,
} from "@/lib/deployments";

import { RefreshButton } from "./refresh-button";

export const metadata: Metadata = {
  title: "Settings",
  description:
    "This deployment's environment and commit, and recent deployments.",
};

const ENVIRONMENT_BADGE: Record<
  Environment,
  "default" | "secondary" | "outline"
> = {
  production: "default",
  preview: "secondary",
  development: "outline",
  test: "outline",
};

const STATE_STYLES: Record<DeploymentState, string> = {
  QUEUED: "bg-muted text-muted-foreground",
  INITIALIZING: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  BUILDING: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  READY: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  ERROR: "bg-destructive/15 text-destructive",
  CANCELED: "bg-muted text-muted-foreground",
};

function StateBadge({ state }: { state: DeploymentState }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium",
        STATE_STYLES[state],
      )}
    >
      {isInProgress(state) && (
        <span className="size-1.5 animate-pulse rounded-full bg-current" />
      )}
      {state.charAt(0) + state.slice(1).toLowerCase()}
    </span>
  );
}

function timeAgo(date: Date, now: number): string {
  const seconds = Math.max(0, Math.round((now - date.getTime()) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

function DeploymentRow({
  deployment,
  now,
}: {
  deployment: Deployment;
  now: number;
}) {
  return (
    <li className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <StateBadge state={deployment.state} />
          <span className="text-xs text-muted-foreground capitalize">
            {deployment.target}
          </span>
          {deployment.branch && (
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
              {deployment.branch}
            </code>
          )}
        </div>
        <p className="truncate text-sm">
          {deployment.commitMessage ?? deployment.url}
          {deployment.commitSha && (
            <span className="ml-2 font-mono text-xs text-muted-foreground">
              {deployment.commitSha.slice(0, 7)}
            </span>
          )}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
        {deployment.author && <span>{deployment.author}</span>}
        <time dateTime={deployment.createdAt.toISOString()}>
          {timeAgo(deployment.createdAt, now)}
        </time>
        <a
          href={deployment.inspectorUrl ?? `https://${deployment.url}`}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-foreground underline-offset-4 hover:underline"
        >
          Open
        </a>
      </div>
    </li>
  );
}

async function DeploymentList() {
  // Deployments change by the second, so fetch them on every request.
  await connection();
  const result = await getDeployments();

  if (result.status === "not-configured") {
    return (
      <p className="text-sm text-muted-foreground">
        Set <code className="font-mono">VERCEL_TOKEN</code> and{" "}
        <code className="font-mono">VERCEL_PROJECT_ID</code> (and{" "}
        <code className="font-mono">VERCEL_TEAM_ID</code> for a team project) to
        list deployments here. See{" "}
        <code className="font-mono">.env.example</code>.
      </p>
    );
  }

  if (result.status === "error") {
    return <p className="text-sm text-destructive">{result.message}</p>;
  }

  const now = result.fetchedAt;
  const active = result.deployments.filter((d) => isInProgress(d.state));
  const recent = result.deployments.filter((d) => !isInProgress(d.state));

  return (
    <div className="space-y-6">
      <section>
        <h3 className="text-sm font-medium">In progress ({active.length})</h3>
        {active.length === 0 ? (
          <p className="py-3 text-sm text-muted-foreground">
            No deployments are running right now.
          </p>
        ) : (
          <ul className="divide-y">
            {active.map((d) => (
              <DeploymentRow key={d.id} deployment={d} now={now} />
            ))}
          </ul>
        )}
      </section>
      <section>
        <h3 className="text-sm font-medium">Recent</h3>
        {recent.length === 0 ? (
          <p className="py-3 text-sm text-muted-foreground">
            No deployments yet.
          </p>
        ) : (
          <ul className="divide-y">
            {recent.map((d) => (
              <DeploymentRow key={d.id} deployment={d} now={now} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function DeploymentListSkeleton() {
  return (
    <div className="space-y-3" aria-label="Loading deployments">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-10 animate-pulse rounded-md bg-muted" />
      ))}
    </div>
  );
}

export default function SettingsPage() {
  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 px-6 py-12">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">
          How {config.app.name} is running and what is being deployed.
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>This deployment</CardTitle>
          <CardDescription>The build serving this page.</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Environment</dt>
            <dd>
              <Badge
                variant={ENVIRONMENT_BADGE[config.environment]}
                className="capitalize"
              >
                {config.environment}
              </Badge>
            </dd>
            <dt className="text-muted-foreground">Commit</dt>
            <dd className="font-mono">{config.deployment.commit}</dd>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Deployments</CardTitle>
          <CardDescription>
            Builds running now and the latest ones from Vercel.
          </CardDescription>
          <CardAction>
            <RefreshButton />
          </CardAction>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<DeploymentListSkeleton />}>
            <DeploymentList />
          </Suspense>
        </CardContent>
      </Card>
    </main>
  );
}
