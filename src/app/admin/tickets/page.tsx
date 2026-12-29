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
import { cacheSummary } from "@/lib/cache";
import { githubEnabled, githubRepo } from "@/lib/github";
import { lagSummary, lastSync, listTickets } from "@/lib/tickets";

import { SyncForm } from "./sync-form";

export const metadata: Metadata = {
  title: "Tickets",
};

const when = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

// A time span as `1.2 s`, `4 min` or `2 h`.
function span(ms: number | null) {
  if (ms === null) return "none yet";
  if (ms < 60_000) return `${Math.round(ms / 100) / 10} s`;
  if (ms < 3_600_000) return `${Math.round(ms / 60_000)} min`;
  return `${Math.round(ms / 3_600_000)} h`;
}

function Stat({
  name,
  value,
  unit,
  note,
}: {
  name: string;
  value: string | number;
  unit: string;
  note: string;
}) {
  return (
    <Card>
      <CardContent className="space-y-1">
        <p className="text-sm text-muted-foreground">{name}</p>
        <p className="text-2xl font-semibold tabular-nums">
          {value}{" "}
          <span className="text-sm font-medium text-muted-foreground">
            {unit}
          </span>
        </p>
        <p className="text-xs text-muted-foreground">{note}</p>
      </CardContent>
    </Card>
  );
}

// The copy of the ticketing system the assistant searches, how fresh it is and
// how the page cache is doing. It reads the database on each request.
export default function TicketsPage() {
  return (
    <Suspense
      fallback={
        <div
          className="h-48 animate-pulse rounded-xl bg-muted"
          aria-label="Loading the tickets"
        />
      }
    >
      <Tickets />
    </Suspense>
  );
}

async function Tickets() {
  await connection();
  const enabled = githubEnabled();
  const source = enabled ? githubRepo() : undefined;
  const name = source ? `${source.owner}/${source.repo}` : undefined;
  const [tickets, sync, freshness] = name
    ? await Promise.all([listTickets(name), lastSync(name), lagSummary(24)])
    : [[], undefined, undefined];
  const cache = cacheSummary();

  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between gap-4">
        <div className="max-w-xl space-y-1">
          <h1 className="text-3xl font-semibold tracking-tight">Tickets</h1>
          <p className="text-muted-foreground">
            {name ? (
              <>
                A copy of <span className="font-medium">{name}</span>&apos;s
                issues, which is what the assistant searches.
              </>
            ) : (
              "The assistant searches a copy of the ticketing system."
            )}
          </p>
        </div>
        {name ? <SyncForm /> : null}
      </div>

      {!name ? (
        <Card>
          <CardContent>
            <p className="text-sm">
              No repository is set. Set <code>GITHUB_TOKEN</code> and{" "}
              <code>GITHUB_REPO</code> (owner/name) in the environment to pull
              its issues.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="flex flex-wrap gap-x-10 gap-y-2 text-sm">
            <p>
              <span className="text-muted-foreground">Repository </span>
              <span className="font-medium">{name}</span>
            </p>
            <p>
              <span className="text-muted-foreground">Tickets </span>
              <span className="font-medium">{tickets.length}</span>
            </p>
            <p>
              <span className="text-muted-foreground">Last pull </span>
              <span className="font-medium">
                {sync
                  ? `${when.format(sync.pulledAt)} UTC, ${sync.count} ${sync.count === 1 ? "change" : "changes"}`
                  : "Not pulled yet"}
              </span>
            </p>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {freshness ? (
          <>
            <Stat
              name="Copy"
              value={freshness.size}
              unit={freshness.size === 1 ? "ticket" : "tickets"}
              note="issues and requests"
            />
            <Stat
              name="Median lag"
              value={span(freshness.lag.webhook)}
              unit="webhook"
              note={`${span(freshness.lag.pull)} by pull · last 24 h`}
            />
            <Stat
              name="Reconciliation, last day"
              value={freshness.missed}
              unit="missed"
              note={`${freshness.gone} gone`}
            />
          </>
        ) : null}
        <Stat
          name="Page cache"
          value={`${Math.round(cache.hitRate * 100)}%`}
          unit="hits"
          note={`${cache.reads} ${cache.reads === 1 ? "read" : "reads"} · median age served ${span(cache.medianAgeMs)}`}
        />
      </div>

      {tickets.length > 0 ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>#</TableHead>
              <TableHead>Title</TableHead>
              <TableHead>State</TableHead>
              <TableHead>Assignee</TableHead>
              <TableHead>Labels</TableHead>
              <TableHead>Updated (UTC)</TableHead>
              <TableHead>
                <span className="sr-only">Link</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {tickets.map((ticket) => (
              <TableRow key={ticket.id}>
                <TableCell className="text-muted-foreground tabular-nums">
                  {ticket.number}
                </TableCell>
                <TableCell className="max-w-96 break-words whitespace-normal">
                  {ticket.title}
                </TableCell>
                <TableCell>
                  <Badge
                    variant={ticket.state === "open" ? "default" : "secondary"}
                  >
                    {ticket.state}
                  </Badge>
                </TableCell>
                <TableCell>{ticket.assignee ?? "—"}</TableCell>
                <TableCell className="space-x-1">
                  {ticket.labels.map((label) => (
                    <Badge key={label} variant="outline">
                      {label}
                    </Badge>
                  ))}
                </TableCell>
                <TableCell className="text-muted-foreground tabular-nums">
                  {when.format(ticket.updatedAt)}
                </TableCell>
                <TableCell>
                  <a
                    href={ticket.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm underline underline-offset-4"
                  >
                    Open ↗
                  </a>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : null}
    </div>
  );
}
