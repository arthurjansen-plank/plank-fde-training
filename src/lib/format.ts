// When a request was filed, in UTC, so the server and every reader agree.
const filedAt = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

export function formatFiledAt(iso: string): string {
  return filedAt.format(new Date(iso));
}
