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
import { githubEnabled, githubRepo } from "@/lib/github";
import { lastSync, listTickets } from "@/lib/tickets";

import { SyncForm } from "./sync-form";

export const metadata: Metadata = {
  title: "Tickets",
};

const when = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

// The copy of the ticketing system the assistant searches, and when it was
// last pulled. It reads the database on each request.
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
  const [tickets, sync] = name
    ? await Promise.all([listTickets(name), lastSync(name)])
    : [[], undefined];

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
        <>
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
                        variant={
                          ticket.state === "open" ? "default" : "secondary"
                        }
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
        </>
      )}
    </div>
  );
}
