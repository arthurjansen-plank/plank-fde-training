import { readFile } from "node:fs/promises";

import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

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
import {
  boardOf,
  byTime,
  failedCalls,
  frameworkTotals,
  loadFleet,
  type Card as TaskCard,
} from "@/lib/eval-board";
import { FLOOR, loadScoreboard } from "@/lib/scoreboard";

export const metadata: Metadata = {
  title: "Evals",
};

const when = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});
const count = new Intl.NumberFormat("en");
// The latest runs only: the scoreboard grows every night.
const RUNS_SHOWN = 50;

// Every recorded run of each eval, with its 95% margin. It reads files and the
// traces table on each request.
export default function EvalsPage() {
  return (
    <Suspense
      fallback={
        <div
          className="h-48 animate-pulse rounded-xl bg-muted"
          aria-label="Loading the evals"
        />
      }
    >
      <Board />
    </Suspense>
  );
}

async function Board() {
  await connection();
  const [entries, fleet, failed, frameworks] = await Promise.all([
    loadScoreboard(),
    loadFleet(),
    failedCalls(24),
    // Kept in the deploy by next.config.ts; a missing file is an empty table.
    readFile("docs/frameworks.md", "utf8")
      .then(frameworkTotals)
      .catch(() => []),
  ]);
  const runs = byTime(entries).reverse().slice(0, RUNS_SHOWN);

  return (
    <div className="space-y-8">
      <div className="max-w-xl space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Evals</h1>
        <p className="text-muted-foreground">
          Every recorded run of each eval, with its 95% margin. A change inside
          the margin is noise.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {boardOf(entries).map((card) => (
          <TaskSummary key={card.task} card={card} />
        ))}
      </div>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Runs</h2>
        {runs.length === 0 ? (
          <p className="text-sm text-muted-foreground">No runs recorded yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When (UTC)</TableHead>
                <TableHead>Task</TableHead>
                <TableHead>Commit</TableHead>
                <TableHead>Set</TableHead>
                <TableHead className="text-right">Mean</TableHead>
                <TableHead className="text-right">± 95%</TableHead>
                <TableHead>Gate</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {runs.map((run, index) => (
                <TableRow
                  key={`${run.at}-${run.task}-${run.smoke}-${run.commit}-${index}`}
                >
                  <TableCell>{when.format(new Date(run.at))}</TableCell>
                  <TableCell>{run.task}</TableCell>
                  <TableCell className="font-mono">{run.commit}</TableCell>
                  <TableCell>{run.smoke ? "smoke" : "full"}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {run.mean.toFixed(2)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {run.margin.toFixed(2)}
                  </TableCell>
                  <TableCell>
                    {run.mean < FLOOR ? (
                      <Badge variant="destructive">FAIL</Badge>
                    ) : (
                      <Badge variant="outline">PASS</Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Fallbacks today</h2>
        {failed.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No failed model calls in the last 24 hours.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Call</TableHead>
                <TableHead>Model</TableHead>
                <TableHead className="text-right">Times</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {failed.map((call) => (
                <TableRow key={`${call.name}-${call.model}`}>
                  <TableCell>{call.name}</TableCell>
                  <TableCell>{call.model}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {count.format(call.count)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Frameworks</h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Framework</TableHead>
              <TableHead className="text-right">Runs</TableHead>
              <TableHead className="text-right">Tokens in</TableHead>
              <TableHead className="text-right">Dollars</TableHead>
              <TableHead className="text-right">Findings</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {frameworks.map((row) => (
              <TableRow key={row.framework}>
                <TableCell>{row.framework}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {row.runs}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {row.tokensIn}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {row.dollars}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {row.findings}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">The fleet</h2>
        {fleet === null ? (
          <p className="text-sm text-muted-foreground">No fleet numbers yet.</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            <Stat label="Tasks merged" value={String(fleet.merged)} />
            <Stat
              label="Reverts"
              value={String(fleet.reverts)}
              note={`${
                fleet.merged
                  ? Math.round((fleet.reverts / fleet.merged) * 100)
                  : 0
              }% of merges`}
            />
            <Stat
              label="Start to merge"
              value={`${fleet.startToMerge.median} min`}
              note={`median; p90 ${fleet.startToMerge.p90} min`}
            />
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note?: string;
}) {
  return (
    <Card>
      <CardContent className="space-y-1">
        <div className="text-sm text-muted-foreground">{label}</div>
        <div className="text-2xl font-semibold">{value}</div>
        {note && <div className="text-xs text-muted-foreground">{note}</div>}
      </CardContent>
    </Card>
  );
}

const SPARK = { width: 220, height: 36 };

// The means as an inline SVG polyline, 0 to 1 from the bottom up.
function sparkline(means: number[]): string {
  return means
    .map((mean, i) => {
      const x = means.length > 1 ? (i / (means.length - 1)) * SPARK.width : 0;
      const y = SPARK.height - 4 - mean * (SPARK.height - 8);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

function TaskSummary({ card }: { card: TaskCard }) {
  const { task, last, baseline, means } = card;
  return (
    <Card data-task={task}>
      <CardContent className="space-y-1">
        <div className="text-sm text-muted-foreground">
          {task}
          {last ? ` · ${last.cases} cases` : ""}
        </div>
        {last ? (
          <>
            <div className="text-2xl font-semibold">
              {last.mean.toFixed(2)}{" "}
              <span className="text-xs font-normal text-muted-foreground">
                ± {last.margin.toFixed(2)}
              </span>
            </div>
            <div className="text-xs text-muted-foreground">
              last run {last.commit}
              {baseline ? ` · baseline ${baseline.mean.toFixed(2)}` : ""}
            </div>
          </>
        ) : (
          <div className="text-sm text-muted-foreground">No full run yet.</div>
        )}
        {means.length > 0 && (
          <svg
            width={SPARK.width}
            height={SPARK.height}
            role="img"
            aria-label={`${task}: the means of the last ${means.length} runs`}
          >
            <polyline
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              points={sparkline(means)}
            />
          </svg>
        )}
      </CardContent>
    </Card>
  );
}
