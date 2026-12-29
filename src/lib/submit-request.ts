import { ErrorResponse, RequestResponse } from "@/app/api/requests/types";
import { RequestDraft } from "@/lib/request-model";

// The submit_request action of a generated form (src/lib/catalog.ts): checks
// the form's values with the request schema (any team: the server checks it), files them through
// POST /api/requests, and says how it went. It runs in the browser and never
// throws: every failure becomes a message the page can show.

export type SubmitResult = {
  ok: boolean;
  message: string;
  id?: string;
};

export type SubmitParams = {
  title?: unknown;
  details?: unknown;
  team?: unknown;
  priority?: unknown;
};

const firstIssue = (issues: { message: string }[]) =>
  issues[0]?.message ?? "The request is not valid.";

export async function submitRequest(
  params: SubmitParams | undefined,
  fetcher: typeof fetch = fetch,
): Promise<SubmitResult> {
  const parsed = RequestDraft.safeParse({
    title: params?.title ?? "",
    details: params?.details ?? undefined,
    team: params?.team ?? undefined,
    priority: params?.priority ?? undefined,
  });
  if (!parsed.success) {
    return { ok: false, message: firstIssue(parsed.error.issues) };
  }

  try {
    const res = await fetcher("/api/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed.data),
    });
    const json: unknown = await res.json().catch(() => null);
    if (res.status === 201) {
      const body = RequestResponse.safeParse(json);
      if (!body.success) {
        return {
          ok: false,
          message:
            "The request was sent, but the server's answer could not be read. Check the requests list.",
        };
      }
      const { request } = body.data;
      return {
        ok: true,
        id: request.id,
        message: `Filed "${request.title}" for the ${request.team} team. It is on the requests list.`,
      };
    }
    const error = ErrorResponse.safeParse(json);
    return {
      ok: false,
      message: error.success
        ? firstIssue(error.data.issues)
        : `The request could not be filed (HTTP ${res.status}).`,
    };
  } catch {
    return {
      ok: false,
      message: "The request could not be filed: the server did not answer.",
    };
  }
}
