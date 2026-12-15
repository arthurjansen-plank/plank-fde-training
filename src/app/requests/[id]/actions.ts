"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { track } from "@/lib/analytics";
import { config } from "@/lib/config";
import { investigate } from "@/lib/investigate";
import { rateLimiter } from "@/lib/rate-limit";
import { saveReport } from "@/lib/reports";
import { STATUSES } from "@/lib/request-model";
import { getRequest, updateRequest } from "@/lib/requests";
import { chatModel } from "@/lib/web-chat";

// The detail page's Server Action: moves a request to another status, then
// refresh() re-renders the page so it shows the new status without a reload.
// Each status button binds its own id and status, so the form sends no fields.

const StatusChange = z.object({
  id: z.uuid(),
  status: z.enum(STATUSES),
});

export async function changeStatus(id: string, status: string): Promise<void> {
  // Bound arguments still come from the client, so check them like any input.
  const parsed = StatusChange.safeParse({ id, status });
  if (!parsed.success) return;

  // The status before the change, for analytics. Moving a request to the
  // status it already has changes nothing, so it records nothing.
  const before = await getRequest(parsed.data.id);
  if (!before || before.status === parsed.data.status) return;

  const changed = await updateRequest(parsed.data.id, {
    status: parsed.data.status,
  });
  if (!changed) return;
  await track("request_status_changed", {
    requestId: changed.id,
    from: before.status,
    status: changed.status,
  });
  refresh();
}

// The page's other Server Action: the research analyst investigates the
// request (its title and details are the question) and files its report on
// it, then refresh() shows the report. It runs for minutes, so the page sets
// maxDuration = 300 to match the analyst's 300-second limit. The form calls
// it through useActionState: it returns nothing when the report is filed, or
// a message the form shows when no report was made.
//
// Each run costs real model calls, from a page with no login, so a request
// can be investigated at most 3 times an hour (per server instance).
const INVESTIGATIONS_PER_HOUR = 3;
const investigations = rateLimiter({
  limit: INVESTIGATIONS_PER_HOUR,
  windowMs: 60 * 60 * 1000,
});

export type InvestigateState = string | undefined;

// useActionState also passes the last state and the form data: neither is
// needed, since the id is bound and the form sends no fields.
export async function investigateRequest(
  id: string,
): Promise<InvestigateState> {
  const request = z.uuid().safeParse(id).success
    ? await getRequest(id)
    : undefined;
  if (!request) return "This request no longer exists.";
  const allowed = investigations.hit(request.id);
  if (!allowed.ok) {
    const minutes = Math.ceil(allowed.retryAfterSeconds / 60);
    return `A request can be investigated ${INVESTIGATIONS_PER_HOUR} times an hour. Try again in ${minutes} min.`;
  }

  const question = request.details
    ? `${request.title}\n\n${request.details}`
    : request.title;
  try {
    const result = await investigate(
      question,
      { analyst: chatModel(), specialist: chatModel("small") },
      { braveSearchKey: config.braveSearchKey },
    );
    await saveReport(request.id, {
      report: result.report,
      findings: result.findings,
      dollars: result.total,
    });
    await track("request_investigated", {
      requestId: request.id,
      dollars: result.total,
      findings: result.findings.length,
      outcome: result.run.stopped,
    });
  } catch (error) {
    console.error("Investigate: the run failed:", error);
    return "The investigation failed, and no report was filed. Try again in a moment.";
  }
  refresh();
  return undefined;
}
