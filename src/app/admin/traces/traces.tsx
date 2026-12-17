import type { ReactNode } from "react";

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
import type { TraceSummary } from "@/lib/tracing";

// The traces dashboard: the totals, the spend by tenant and by prompt
// version, and the latest calls.

const count = new Intl.NumberFormat("en");
const clock = new Intl.DateTimeFormat("en-GB", {
  timeStyle: "medium",
  timeZone: "UTC",
});

// Four decimals: a call often costs a fraction of a cent. "—" for a model
// with no listed price, which isn't the same as free.
const dollars = (amount: number | null) =>
  amount === null ? "—" : `$${amount.toFixed(4)}`;
const seconds = (ms: number | null) =>
  ms === null ? "—" : `${(ms / 1000).toFixed(1)} s`;

// Whom a call served, in words. A visitor's id is what tells WorkBot who they
// are (their cookie) and this page has no login, so only its start is shown.
export function tenantName(tenant: string): string {
  return /^[0-9a-f]{8}-/i.test(tenant)
    ? `Visitor ${tenant.slice(0, 4)}`
    : tenant;
}

export function Traces({ summary }: { summary: TraceSummary }) {
  const { totals, tenants, prompts, latest } = summary;
  if (totals.calls === 0) {
    return (
      <p className="rounded-xl border border-dashed px-6 py-12 text-center text-sm text-muted-foreground">
        No model calls in the last 24 hours. Send a chat message, and its cost
        appears here.
      </p>
    );
  }
  return (
    <>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Stat label="Calls" value={count.format(totals.calls)} />
        <Stat label="Errors" value={count.format(totals.errors)} />
        <Stat label="Spend" value={dollars(totals.dollars)} />
        <Stat label="Cached tokens" value={count.format(totals.cached)} />
        <Stat label="Half the calls within (p50)" value={seconds(totals.p50)} />
        <Stat label="95% within (p95)" value={seconds(totals.p95)} />
      </dl>

      <NumberTable
        title="Spend by tenant"
        heads={["Tenant", "Calls", "Spend"]}
        rows={tenants.map((row) => ({
          key: row.tenant,
          cells: [
            tenantName(row.tenant),
            count.format(row.calls),
            dollars(row.dollars),
          ],
        }))}
      />

      {prompts.length > 0 && (
        <NumberTable
          title="By prompt version"
          heads={["Prompt", "Calls", "Spend", "p50"]}
          rows={prompts.map((row) => ({
            key: row.prompt,
            cells: [
              row.prompt,
              count.format(row.calls),
              dollars(row.dollars),
              seconds(row.p50),
            ],
          }))}
        />
      )}

      <NumberTable
        title="Latest calls"
        text={4}
        heads={[
          "Time (UTC)",
          "Tenant",
          "Name",
          "Model",
          "In",
          "Cached",
          "Out",
          "Spend",
          "Time",
          "Result",
        ]}
        rows={latest.map((call) => ({
          key: call.seq,
          cells: [
            clock.format(call.at),
            tenantName(call.tenant),
            call.name,
            call.model.replace(/^claude-/, ""),
            count.format(call.input),
            count.format(call.cached),
            count.format(call.output),
            dollars(call.dollars),
            seconds(call.ms),
            call.ok ? (
              "OK"
            ) : (
              <Badge variant="destructive">{call.error ?? "Failed"}</Badge>
            ),
          ],
        }))}
      />
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardContent>
        <dt className="text-sm text-muted-foreground">{label}</dt>
        <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
      </CardContent>
    </Card>
  );
}

// A titled table: the first `text` columns read left to right, the rest are
// numbers, lined up on the right.
function NumberTable({
  title,
  heads,
  rows,
  text = 1,
}: {
  title: string;
  heads: string[];
  rows: { key: string | number; cells: ReactNode[] }[];
  text?: number;
}) {
  const align = (column: number) =>
    column < text ? undefined : "text-right tabular-nums";
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      <Table>
        <TableHeader>
          <TableRow>
            {heads.map((head, i) => (
              <TableHead key={head} className={align(i)}>
                {head}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ key, cells }) => (
            <TableRow key={key}>
              {cells.map((cell, i) => (
                <TableCell key={heads[i]} className={align(i)}>
                  {cell}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
