import Link from "next/link";

import { PriorityBadge, StatusBadge } from "@/components/request-badges";
import { buttonVariants } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatFiledAt } from "@/lib/format";
import { TEAM_LABELS } from "@/lib/customer";
import { type WorkRequest } from "@/lib/request-model";

// The requests list on /requests: a table, newest first, or an empty state.
// Each title links to its request's page.

export function RequestsTable({
  requests,
  filtered = false,
}: {
  requests: WorkRequest[];
  // True when the list is narrowed by filters, so "empty" means "no match".
  filtered?: boolean;
}) {
  if (requests.length === 0 && filtered) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed px-6 py-16 text-center">
        <p className="font-medium">No requests match these filters</p>
        <Link
          href="/requests"
          className={buttonVariants({ variant: "outline" })}
        >
          Clear filters
        </Link>
      </div>
    );
  }

  if (requests.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed px-6 py-16 text-center">
        <p className="font-medium">No requests yet</p>
        <p className="max-w-sm text-sm text-muted-foreground">
          File the first one, and it shows up here for its team.
        </p>
        <Link href="/requests/new" className={buttonVariants()}>
          New request
        </Link>
      </div>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Title</TableHead>
          <TableHead>Team</TableHead>
          <TableHead>Priority</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">Filed (UTC)</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {requests.map((request) => (
          <TableRow key={request.id}>
            <TableCell className="font-medium">
              <Link
                href={`/requests/${request.id}`}
                className="underline-offset-4 hover:underline"
              >
                {request.title}
              </Link>
            </TableCell>
            <TableCell>{TEAM_LABELS[request.team]}</TableCell>
            <TableCell>
              <PriorityBadge priority={request.priority} />
            </TableCell>
            <TableCell>
              <StatusBadge status={request.status} />
            </TableCell>
            <TableCell className="text-right text-muted-foreground">
              {formatFiledAt(request.createdAt)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
