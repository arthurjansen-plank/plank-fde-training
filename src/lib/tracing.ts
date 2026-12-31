import { AsyncLocalStorage } from "node:async_hooks";

import type {
  LanguageModelV4,
  LanguageModelV4StreamPart,
  LanguageModelV4Usage,
} from "@ai-sdk/provider";
import { APICallError, wrapLanguageModel } from "ai";
import { io } from "next/cache";
import { z } from "zod";

import { query } from "@/lib/db";
import { isSimulatedOutage } from "@/lib/fallback";
import { costOf } from "@/lib/providers";
import { redact } from "@/lib/redact";

// What each model call cost, how long it took, whether it failed and whom it
// served: one row per call in `traces`. Numbers and ids only, never the text
// of a call, so the table holds nobody's words.
//
// traced(model) records every call a model makes. withTrace(...), at the top
// of a route or an action, says who the calls inside it are for.

export type TraceContext = {
  // Whom the cost is charged to: a visitor's id, or a part of WorkBot such as
  // "api", "admin", "workflow" or "terminal".
  caller: string;
  // What the call is for: "chat", "summary", "extract".
  name: string;
  // The prompt version that answered, as "workbot/system@2".
  prompt?: string;
};

const context = new AsyncLocalStorage<TraceContext>();

// Runs `fn`; every traced model call inside it, however deep, is recorded
// under `trace`. An inner withTrace wins over the one around it.
export function withTrace<T>(trace: TraceContext, fn: () => T): T {
  return context.run(trace, fn);
}

// Whom the calls here are for: the caller of the withTrace around them.
export function currentCaller(): string {
  return context.getStore()?.caller ?? "none";
}

export type Call = TraceContext & {
  model: string;
  usage: Parameters<typeof costOf>[1];
  // Left out when nobody timed the call.
  ms?: number;
  // Why it failed, in a few safe words; left out when it didn't.
  error?: string;
};

// Keeps one call. It never throws: a reply must not fail because its cost
// couldn't be written down.
export async function recordTrace(call: Call): Promise<void> {
  try {
    await query(
      `INSERT INTO traces
         (at, caller, name, prompt,model, input, output, cached, dollars, ms, ok, error)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        new Date().toISOString(),
        call.caller,
        call.name,
        call.prompt ?? null,
        call.model,
        call.usage.inputTokens ?? 0,
        call.usage.outputTokens ?? 0,
        call.usage.inputTokenDetails?.cacheReadTokens ?? 0,
        // Unknown, not free: a call that was cut short reports no tokens.
        call.usage.inputTokens === undefined
          ? null
          : (costOf(call.model, call.usage) ?? null),
        call.ms === undefined ? null : Math.round(call.ms),
        call.error === undefined,
        call.error === undefined ? null : redact(call.error),
      ],
    );
  } catch (error) {
    console.error("A trace could not be saved:", error);
  }
}

// A failure in a few words: the error's name and HTTP status. Its message is
// left out, because a provider's message can quote the request; a simulated
// outage's is kept, as it only names the model.
export function errorName(error: unknown): string {
  if (isSimulatedOutage(error)) return error.message;
  if (APICallError.isInstance(error) && error.statusCode) {
    return `${error.name} ${error.statusCode}`;
  }
  return error instanceof Error ? error.name : "Error";
}

function usageOf(usage: LanguageModelV4Usage | undefined): Call["usage"] {
  return {
    inputTokens: usage?.inputTokens.total,
    outputTokens: usage?.outputTokens.total,
    inputTokenDetails: {
      cacheReadTokens: usage?.inputTokens.cacheRead,
      cacheWriteTokens: usage?.inputTokens.cacheWrite,
    },
  };
}

// The same model, recording each call made inside a withTrace. A call outside
// one isn't recorded: a one-off script needs no database to run.
export function traced(model: LanguageModelV4): LanguageModelV4 {
  return wrapLanguageModel({
    model,
    middleware: {
      specificationVersion: "v4",
      wrapGenerate: async ({ doGenerate, params }) => {
        const end = start(model.modelId, params.abortSignal);
        try {
          const result = await doGenerate();
          await end({ usage: result.usage });
          return result;
        } catch (error) {
          await end({ error });
          throw error;
        }
      },
      wrapStream: async ({ doStream, params }) => {
        const end = start(model.modelId, params.abortSignal);
        try {
          const result = await doStream();
          return { ...result, stream: watch(result.stream, end) };
        } catch (error) {
          await end({ error });
          throw error;
        }
      },
    },
  });
}

type End = (outcome: {
  usage?: LanguageModelV4Usage;
  error?: unknown;
}) => Promise<void>;

// Starts one call's clock. The function it returns records the call. Whom it
// is for is read here, not at the end: a stream ends in its reader's hands,
// outside the withTrace that started it.
function start(model: string, signal: AbortSignal | undefined): End {
  const trace = context.getStore();
  const began = performance.now();
  let ended = false;
  return async ({ usage, error }) => {
    // Once per call: a cancelled stream can end twice, in cancel() and in the
    // read that was under way.
    if (!trace || ended) return;
    ended = true;
    // Somebody closing the page isn't the model failing; a deadline is.
    const left = signal?.aborted && signal.reason?.name !== "TimeoutError";
    await recordTrace({
      ...trace,
      model,
      usage: usageOf(usage),
      ms: performance.now() - began,
      error: error === undefined || left ? undefined : errorName(error),
    });
  };
}

// Passes a stream on, and records the call when it ends, breaks or is
// cancelled. The last part carries the tokens.
function watch(
  stream: ReadableStream<LanguageModelV4StreamPart>,
  end: End,
): ReadableStream<LanguageModelV4StreamPart> {
  const reader = stream.getReader();
  let usage: LanguageModelV4Usage | undefined;
  let error: unknown;
  return new ReadableStream({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) {
          await end({ usage, error });
          controller.close();
          return;
        }
        if (value.type === "finish") usage = value.usage;
        if (value.type === "error") error = value.error;
        controller.enqueue(value);
      } catch (broken) {
        await end({ usage, error: broken });
        controller.error(broken);
      }
    },
    async cancel(reason) {
      await end({ usage, error });
      await reader.cancel(reason);
    },
  });
}

// --- the dashboard's numbers -------------------------------------------------

// Whom a call served, in words. A visitor's id is what tells WorkBot who they
// are (their cookie), and the page has no login, so only its start leaves
// this file.
export function callerName(caller: string): string {
  return /^[0-9a-f]{8}-/i.test(caller)
    ? `Visitor ${caller.slice(0, 4)}`
    : caller;
}

const Caller = z.string().transform(callerName);

const Totals = z.object({
  calls: z.number(),
  errors: z.number(),
  dollars: z.number(),
  cached: z.number(),
  // Null with no timed call.
  p50: z.number().nullable(),
  p95: z.number().nullable(),
});

const CallerSpend = z.object({
  caller: Caller,
  calls: z.number(),
  dollars: z.number(),
});

const PromptSpend = z.object({
  prompt: z.string(),
  calls: z.number(),
  dollars: z.number(),
  p50: z.number().nullable(),
});

const Trace = z.object({
  seq: z.coerce.number(),
  at: z.coerce.date(),
  caller: Caller,
  name: z.string(),
  model: z.string(),
  input: z.number(),
  output: z.number(),
  cached: z.number(),
  dollars: z.number().nullable(),
  ms: z.number().nullable(),
  ok: z.boolean(),
  error: z.string().nullable(),
});

export type TraceSummary = {
  totals: z.infer<typeof Totals>;
  callers: z.infer<typeof CallerSpend>[];
  prompts: z.infer<typeof PromptSpend>[];
  latest: z.infer<typeof Trace>[];
};

const SPEND = "count(*)::int AS calls, coalesce(sum(dollars), 0) AS dollars";
const percentile = (p: number) =>
  `percentile_cont(${p}) WITHIN GROUP (ORDER BY ms)`;

const Spend = z.object({
  calls: z.number(),
  dollars: z.number(),
  p95: z.number().nullable(),
});

// What a caller's calls (of one name, when given) cost since a moment: how
// many, their dollars and the p95 of their time, null with no call.
export async function spend(
  ctx: { caller: string; name?: string },
  since: Date,
): Promise<z.infer<typeof Spend>> {
  const rows = await query(
    `SELECT ${SPEND}, ${percentile(0.95)} AS p95
     FROM traces
     WHERE caller = $1 AND at >= $2 AND ($3::text IS NULL OR name = $3)`,
    [ctx.caller, since.toISOString(), ctx.name ?? null],
  );
  return Spend.parse(rows[0]);
}

// The last `hours` of calls: the totals, the spend by caller and by prompt
// version (the 20 that spent the most), and the 50 latest calls.
export async function traceSummary(hours: number): Promise<TraceSummary> {
  await io();
  const since = [new Date(Date.now() - hours * 3_600_000).toISOString()];
  const [totals, callers, prompts, latest] = await Promise.all([
    query(
      `SELECT ${SPEND}, (count(*) FILTER (WHERE NOT ok))::int AS errors,
              coalesce(sum(cached), 0)::float8 AS cached,
              ${percentile(0.5)} AS p50, ${percentile(0.95)} AS p95
       FROM traces WHERE at > $1`,
      since,
    ),
    query(
      `SELECT caller, ${SPEND} FROM traces WHERE at > $1
       GROUP BY caller ORDER BY dollars DESC, calls DESC, caller LIMIT 20`,
      since,
    ),
    query(
      `SELECT prompt, ${SPEND}, ${percentile(0.5)} AS p50
       FROM traces WHERE at > $1 AND prompt IS NOT NULL
       GROUP BY prompt ORDER BY dollars DESC, prompt LIMIT 20`,
      since,
    ),
    query(
      `SELECT seq, at, caller, name, model, input, output, cached, dollars,
              ms, ok, error
       FROM traces WHERE at > $1 ORDER BY at DESC, seq DESC LIMIT 50`,
      since,
    ),
  ]);
  return {
    totals: Totals.parse(totals[0]),
    callers: z.array(CallerSpend).parse(callers),
    prompts: z.array(PromptSpend).parse(prompts),
    latest: z.array(Trace).parse(latest),
  };
}
