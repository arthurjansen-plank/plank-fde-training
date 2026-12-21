import { Badge } from "@/components/ui/badge";

// A read document's record, field by field: each top-level field with its
// value and the model's confidence. A field to review (under the threshold,
// or with no score) is marked Check, so a person checks those and trusts
// the rest. Values are shown as data, never as HTML.

// "unitPrice" → "Unit price"
export function labelOf(key: string): string {
  const words = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

// A value as one line of text: null as "—", a list by commas, a record as
// "label: value" pairs.
export function textOf(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (Array.isArray(value)) {
    return value.length === 0 ? "—" : value.map(textOf).join(", ");
  }
  if (typeof value === "object") {
    const pairs = Object.entries(value).filter(([, v]) => v !== null);
    return pairs.length === 0
      ? "—"
      : pairs
          .map(([k, v]) => `${labelOf(k).toLowerCase()} ${textOf(v)}`)
          .join(" · ");
  }
  return String(value);
}

// A list of records (an invoice's lines, a form's fields) reads best one per line.
const isRecordList = (value: unknown): value is object[] =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.every((item) => typeof item === "object" && item !== null);

export function DocumentFields({
  data,
  confidence,
  review,
}: {
  data: Record<string, unknown>;
  confidence: Record<string, number>;
  review: string[];
}) {
  if (Object.keys(data).length === 0) {
    return (
      <p className="text-sm text-muted-foreground">No fields were read.</p>
    );
  }

  return (
    <dl className="divide-y text-sm">
      {Object.entries(data).map(([key, value]) => {
        const score = confidence[key];
        const check = review.includes(key);
        return (
          <div
            key={key}
            data-field={key}
            className="grid grid-cols-[9rem_1fr_auto] items-baseline gap-3 py-2"
          >
            <dt className="text-muted-foreground">{labelOf(key)}</dt>
            <dd className="min-w-0 break-words">
              {isRecordList(value) ? (
                <ul className="space-y-1">
                  {value.map((item, i) => (
                    <li key={i}>{textOf(item)}</li>
                  ))}
                </ul>
              ) : (
                textOf(value)
              )}
            </dd>
            <dd className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
              {score === undefined ? "no score" : `${Math.round(score * 100)}%`}
              {check && (
                <Badge
                  variant="destructive"
                  title="Under 70% sure: check it against the document"
                >
                  Check
                </Badge>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
