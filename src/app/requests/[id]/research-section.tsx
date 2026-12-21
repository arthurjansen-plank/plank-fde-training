import { Markdown } from "@/components/markdown";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatFiledAt } from "@/lib/format";
import type { Report } from "@/lib/reports";

import { investigateRequest } from "./actions";
import { InvestigateForm } from "./investigate-form";

// On /requests/<id>, below the details: the research analyst's latest report
// on the request (when it was filed, how many findings, what it cost, the
// report itself and each finding with its source), and the form that runs a
// new investigation. The form is bound to the investigateRequest Server
// Action, so it sends no fields, and shows its message when no report was made.

// A web source opens in a new tab. Anything else, a knowledge-base path or
// another scheme (javascript:), stays text.
function Source({ source }: { source: string }) {
  if (!/^https?:\/\//.test(source)) return source;
  return (
    <a
      href={source}
      className="text-primary underline underline-offset-4 hover:no-underline"
      rel="noreferrer"
      target="_blank"
    >
      {source}
    </a>
  );
}

export function ResearchSection({
  requestId,
  report,
}: {
  requestId: string;
  report: Report | undefined;
}) {
  return (
    <Card aria-label="Research">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <CardTitle>Research</CardTitle>
          <p className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
            {report ? (
              <>
                <span>{formatFiledAt(report.createdAt.toISOString())} UTC</span>
                <span data-research="findings">
                  <b className="text-foreground">{report.findings.length}</b>{" "}
                  {report.findings.length === 1 ? "finding" : "findings"}
                </span>
                <span data-research="cost">
                  <b className="text-foreground">
                    ${report.dollars.toFixed(3)}
                  </b>
                </span>
              </>
            ) : (
              <span>No report yet</span>
            )}
          </p>
        </div>
        <InvestigateForm
          action={investigateRequest.bind(null, requestId)}
          label={report ? "Investigate again" : "Investigate"}
        />
      </CardHeader>
      <CardContent className="space-y-6">
        {report ? (
          <>
            <Markdown>{report.report}</Markdown>
            {report.findings.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-lg font-semibold">Findings</h3>
                <ul className="ml-6 list-disc space-y-1 leading-7">
                  {report.findings.map((finding, i) => (
                    <li key={i} className="break-words">
                      {finding.text}{" "}
                      <span className="font-mono text-xs text-muted-foreground">
                        [<Source source={finding.source} />]
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        ) : (
          <p className="text-muted-foreground">
            The analyst asks the knowledge base and the web, then files a
            sourced report here. A run takes up to 5 minutes.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
