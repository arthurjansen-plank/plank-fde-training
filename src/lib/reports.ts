import { io } from "next/cache";
import { z } from "zod";

import { query } from "@/lib/db";

// The research analyst's reports, filed on the request they answer, so
// whoever picks up the ticket finds them there. Each Investigate adds one;
// the request page shows the latest.

export const ReportFinding = z.object({
  text: z.string(),
  source: z.string(),
});

export const Report = z.object({
  id: z.uuid(),
  requestId: z.uuid(),
  report: z.string(),
  findings: z.array(ReportFinding),
  dollars: z.number().nonnegative(),
  createdAt: z.date(),
});
export type Report = z.infer<typeof Report>;

export const NewReport = Report.pick({
  report: true,
  findings: true,
  dollars: true,
});
export type NewReport = z.infer<typeof NewReport>;

function toReport(row: Record<string, unknown>): Report {
  return Report.parse({
    id: row.id,
    requestId: row.request_id,
    report: row.report,
    // jsonb comes back parsed from pg and PGlite; a string is parsed here.
    findings:
      typeof row.findings === "string"
        ? JSON.parse(row.findings)
        : row.findings,
    dollars: Number(row.dollars),
    createdAt: new Date(String(row.created_at)),
  });
}

const COLUMNS = "id, request_id, report, findings, dollars, created_at";

// Files a report on a request. Throws when the request doesn't exist (the
// foreign key), so a report never points at nothing.
export async function saveReport(
  requestId: string,
  input: NewReport,
): Promise<Report> {
  const { report, findings, dollars } = NewReport.parse(input);
  const rows = await query(
    `INSERT INTO reports (id, request_id, report, findings, dollars, created_at)
     VALUES ($1, $2, $3, $4::jsonb, $5, $6)
     RETURNING ${COLUMNS}`,
    [
      crypto.randomUUID(),
      requestId,
      report,
      JSON.stringify(findings),
      dollars,
      new Date().toISOString(),
    ],
  );
  return toReport(rows[0]);
}

// The newest report on a request, or undefined when it has none. Reads at
// request time, like getRequest.
export async function latestReport(
  requestId: string,
): Promise<Report | undefined> {
  await io();
  if (!z.uuid().safeParse(requestId).success) return undefined;
  const rows = await query(
    `SELECT ${COLUMNS} FROM reports
     WHERE request_id = $1
     ORDER BY created_at DESC, seq DESC
     LIMIT 1`,
    [requestId],
  );
  return rows[0] ? toReport(rows[0]) : undefined;
}
