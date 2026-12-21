import Link from "next/link";

import { labelOf, textOf } from "@/app/requests/[id]/document-fields";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { KIND_NAMES } from "@/lib/documents";
import { formatFiledAt } from "@/lib/format";
import type { InboxItem } from "@/lib/inbox";

import { review } from "./actions";
import { EventButton } from "./live";

// The inbox, one row per document: where it is in the approval workflow, what
// a reviewer has to check, and what they can do about it.

const STATUS: Record<
  InboxItem["status"],
  [label: string, "default" | "secondary" | "destructive" | "outline"]
> = {
  received: ["Received", "outline"],
  extracted: ["Read", "outline"],
  awaiting_review: ["Needs review", "secondary"],
  stored: ["Filed", "default"],
  rejected: ["Rejected", "destructive"],
  expired: ["Expired", "outline"],
  failed: ["Failed", "destructive"],
};

// What the "To check" column says: the doubtful fields with the value that
// was read, so a reviewer knows what they approve. A failed run's own error
// can name the model or the database, so it stays in the row and the engine's
// dashboard.
function ToCheck({ item }: { item: InboxItem }) {
  if (item.status === "failed") return "Reading it failed. Upload it again.";
  if (item.status !== "awaiting_review" || !item.review?.length) return "—";
  return (
    <ul className="space-y-1">
      {item.review.map((field) => (
        <li key={field}>
          <span className="text-destructive">{labelOf(field)}:</span>{" "}
          {textOf(item.record?.[field])}
        </li>
      ))}
    </ul>
  );
}

export function InboxTable({ items }: { items: InboxItem[] }) {
  if (items.length === 0) {
    return (
      <p className="rounded-xl border border-dashed px-6 py-12 text-center text-sm text-muted-foreground">
        No documents yet. Upload some, and follow them here.
      </p>
    );
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Document</TableHead>
          <TableHead>Kind</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>To check</TableHead>
          <TableHead>Received (UTC)</TableHead>
          <TableHead>
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => {
          const [label, variant] = STATUS[item.status];
          return (
            <TableRow key={item.id} data-status={item.status}>
              <TableCell
                className="max-w-48 truncate font-medium"
                title={item.name}
              >
                {item.name}
              </TableCell>
              <TableCell>{item.kind ? KIND_NAMES[item.kind] : "—"}</TableCell>
              <TableCell>
                <Badge variant={variant}>{label}</Badge>
              </TableCell>
              <TableCell className="max-w-64 text-xs break-words whitespace-normal">
                <ToCheck item={item} />
              </TableCell>
              <TableCell className="text-muted-foreground">
                {formatFiledAt(item.createdAt.toISOString())}
              </TableCell>
              <TableCell>
                {item.status === "awaiting_review" && (
                  <div className="flex gap-2">
                    <EventButton
                      action={review.bind(null, item.id, "approve")}
                      label="Approve"
                      aria-label={`Approve ${item.name}`}
                      busy="Approving…"
                    />
                    <EventButton
                      action={review.bind(null, item.id, "reject")}
                      label="Reject"
                      aria-label={`Reject ${item.name}`}
                      busy="Rejecting…"
                      variant="outline"
                    />
                  </div>
                )}
                {item.status === "stored" && item.requestId && (
                  <Link
                    href={`/requests/${item.requestId}`}
                    className="underline underline-offset-4"
                  >
                    Open request
                  </Link>
                )}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
