import Link from "next/link";

import { formatFiledAt } from "@/lib/format";
import type { Notification } from "@/lib/notify";
import { TEAM_LABELS } from "@/lib/request-model";

// The messages WorkBot sent, newest first.

// Who a message is for, in words. An uploader is a visitor's id, and that id
// is what tells WorkBot who they are (their cookie), so it is never shown.
export function recipientName(recipient: string): string {
  if (recipient === "reviewers") return "Reviewers";
  if (recipient === "ops") return "Ops";
  return (
    new Map<string, string>(Object.entries(TEAM_LABELS)).get(recipient) ??
    "Uploader"
  );
}

export function Outbox({ messages }: { messages: Notification[] }) {
  if (messages.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">No messages sent yet.</p>
    );
  }
  return (
    <ul className="divide-y text-sm">
      {messages.map(({ id, recipient, message, link, createdAt }) => (
        <li key={id} className="flex flex-col gap-1 py-2 sm:flex-row sm:gap-4">
          <time
            dateTime={createdAt.toISOString()}
            className="shrink-0 text-muted-foreground tabular-nums sm:w-44"
          >
            {formatFiledAt(createdAt.toISOString())}
          </time>
          <span className="shrink-0 sm:w-24">{recipientName(recipient)}</span>
          <Link
            href={link}
            className="min-w-0 break-words underline-offset-4 hover:underline"
          >
            {message}
          </Link>
        </li>
      ))}
    </ul>
  );
}
