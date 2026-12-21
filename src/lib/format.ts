// When a request was filed, in UTC, so the server and every reader agree.
const filedAt = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

export function formatFiledAt(iso: string): string {
  const date = new Date(iso);
  // format() throws on an invalid date; one bad value must not break the page.
  if (Number.isNaN(date.getTime())) return iso;
  return filedAt.format(date);
}
