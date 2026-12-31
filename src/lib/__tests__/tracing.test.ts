import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { APICallError, generateText, isStepCount, streamText, tool } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { simulatedOutage } from "@/lib/fallback";
import { z } from "zod";

vi.mock("next/cache", () => ({ io: async () => {} }));

import { query } from "@/lib/db";
import { SCHEMA } from "@/lib/schema";
import {
  errorName,
  recordTrace,
  spend,
  traced,
  traceSummary,
  withTrace,
} from "@/lib/tracing";
import { mockAgentModel, mockModel } from "@/test/mock-model";

const CHAT = { caller: "visitor-1", name: "chat", prompt: "workbot/system@2" };
const HAIKU = "claude-haiku-5-5";

const USAGE = {
  // 1,000 tokens in: 100 new, 800 read from the cache, 100 written to it.
  inputTokens: { total: 1000, noCache: 100, cacheRead: 800, cacheWrite: 100 },
  outputTokens: { total: 200, text: 200, reasoning: undefined },
};
// At Haiku's prices: 100 × 0.1 + 800 × 0.01 + 100 × 0.125 + 200 × 0.5.
const DOLLARS = (10 + 8 + 12.5 + 100) / 1_000_000;

const answers = (text: string) =>
  new MockLanguageModelV4({
    modelId: HAIKU,
    doGenerate: async () => ({
      content: [{ type: "text", text }],
      finishReason: { unified: "stop", raw: undefined },
      usage: USAGE,
      warnings: [],
    }),
    doStream: async () => ({
      stream: new ReadableStream({
        start(controller) {
          controller.enqueue({ type: "text-start", id: "1" });
          controller.enqueue({ type: "text-delta", id: "1", delta: text });
          controller.enqueue({ type: "text-end", id: "1" });
          controller.enqueue({
            type: "finish",
            finishReason: { unified: "stop", raw: undefined },
            usage: USAGE,
          });
          controller.close();
        },
      }),
    }),
  });

const rows = () => query("SELECT * FROM traces ORDER BY seq");

beforeEach(async () => {
  await query("DELETE FROM traces");
});

describe("the traces table", () => {
  it("renames an old tenant column to caller, and applies twice", async () => {
    const db = new PGlite({ extensions: { vector } });
    await db.exec(`CREATE TABLE traces (
      seq     bigint GENERATED ALWAYS AS IDENTITY,
      at      timestamptz NOT NULL,
      tenant  text NOT NULL,
      name    text NOT NULL,
      prompt  text,
      model   text NOT NULL,
      input   integer NOT NULL,
      output  integer NOT NULL,
      cached  integer NOT NULL,
      dollars double precision,
      ms      integer,
      ok      boolean NOT NULL,
      error   text
    )`);
    await db.query(
      `INSERT INTO traces (at, tenant, name, model, input, output, cached, ok)
       VALUES (now(), 'api', 'intake', 'm', 1, 1, 0, true)`,
    );
    await db.exec(SCHEMA);
    await db.exec(SCHEMA);
    const { rows: kept } = await db.query("SELECT * FROM traces");
    expect(kept).toMatchObject([{ caller: "api" }]);
    expect(kept[0]).not.toHaveProperty("tenant");
    await db.close();
  });

  it("holds a lock while the schema applies, so 2 instances take turns", async () => {
    const db = new PGlite({ extensions: { vector } });
    const locks = "SELECT 1 FROM pg_locks WHERE locktype = 'advisory'";
    await db.exec(`BEGIN; ${SCHEMA}`);
    expect((await db.query(locks)).rows).toHaveLength(1);
    await db.exec("COMMIT");
    expect((await db.query(locks)).rows).toHaveLength(0);
    await db.close();
  });
});

describe("traced", () => {
  it("records a call with its caller, tokens, cached tokens and dollars", async () => {
    const { text } = await withTrace(CHAT, () =>
      generateText({ model: traced(answers("Hi")), prompt: "A secret" }),
    );
    expect(text).toBe("Hi");
    const [row, ...more] = await rows();
    expect(more).toEqual([]);
    expect(row).toMatchObject({
      caller: "visitor-1",
      name: "chat",
      prompt: "workbot/system@2",
      model: HAIKU,
      input: 1000,
      output: 200,
      cached: 800,
      ok: true,
      error: null,
    });
    expect(row.dollars).toBeCloseTo(DOLLARS, 12);
    expect(row.ms).toBeGreaterThanOrEqual(0);
    // Numbers and ids only: neither the question nor the answer is kept.
    expect(JSON.stringify(row)).not.toMatch(/A secret|Hi/);
  });

  it("records a stream once it has been read, outside the withTrace", async () => {
    const result = withTrace(CHAT, () =>
      streamText({ model: traced(answers("Hello")), prompt: "Hi" }),
    );
    expect(await result.text).toBe("Hello");
    const [row] = await rows();
    expect(row).toMatchObject({
      caller: "visitor-1",
      input: 1000,
      output: 200,
      cached: 800,
      ok: true,
    });
    expect(row.dollars).toBeCloseTo(DOLLARS, 12);
  });

  it("charges every step of a streamed tool loop to the same caller", async () => {
    const result = withTrace(CHAT, () =>
      streamText({
        model: traced(
          mockModel({ tool: "add", input: { a: 1 } }, { text: "Done" }),
        ),
        prompt: "Add",
        tools: {
          add: tool({
            inputSchema: z.object({ a: z.number() }),
            execute: ({ a }) => a + 1,
          }),
        },
        stopWhen: isStepCount(3),
      }),
    );
    expect(await result.text).toBe("Done");
    expect((await rows()).map((row) => row.caller)).toEqual([
      "visitor-1",
      "visitor-1",
    ]);
  });

  it("records a failing call as failed, and still throws", async () => {
    const failing = new MockLanguageModelV4({
      modelId: HAIKU,
      doGenerate: async () => {
        throw new APICallError({
          message: "Invalid prompt: A secret",
          url: "https://example.com",
          requestBodyValues: {},
          statusCode: 400,
        });
      },
    });
    await expect(
      withTrace(CHAT, () =>
        generateText({ model: traced(failing), prompt: "A secret" }),
      ),
    ).rejects.toThrow("Invalid prompt");
    expect(await rows()).toMatchObject([
      { ok: false, error: "AI_APICallError 400", input: 0, dollars: null },
    ]);
  });

  it("records a stream that breaks in the middle as failed", async () => {
    const breaking = new MockLanguageModelV4({
      modelId: HAIKU,
      doStream: async () => ({
        stream: new ReadableStream({
          pull(controller) {
            controller.error(new TypeError("terminated"));
          },
        }),
      }),
    });
    const { stream } = await traceStream(breaking);
    await expect(stream.getReader().read()).rejects.toThrow("terminated");
    expect(await rows()).toMatchObject([{ ok: false, error: "TypeError" }]);
  });

  it("doesn't count a closed page as a failure, but does count a deadline", async () => {
    for (const [reason, ok] of [
      [new DOMException("", "AbortError"), true],
      [new DOMException("", "TimeoutError"), false],
    ] as const) {
      await query("DELETE FROM traces");
      const model = mockAgentModel({ say: "Slow", waitMs: 5_000 });
      const stop = new AbortController();
      const call = withTrace(CHAT, () =>
        generateText({
          model: traced(model),
          prompt: "Hi",
          abortSignal: stop.signal,
        }),
      );
      setTimeout(() => stop.abort(reason), 20);
      await expect(call).rejects.toThrow();
      expect(await rows()).toMatchObject([{ ok }]);
    }
  });

  it("records a stream its reader gave up on", async () => {
    const { stream } = await traceStream(answers("Hello"));
    const reader = stream.getReader();
    await reader.read();
    await reader.cancel();
    expect(await rows()).toMatchObject([
      { ok: true, output: 0, dollars: null },
    ]);
  });

  it("records nothing outside a withTrace", async () => {
    await generateText({ model: traced(answers("Hi")), prompt: "Hi" });
    expect(await rows()).toEqual([]);
  });
});

// One stream straight from the traced model, without the SDK's own handling.
function traceStream(model: MockLanguageModelV4) {
  return withTrace(CHAT, () => traced(model).doStream({ prompt: [] }));
}

describe("recordTrace", () => {
  it("never throws, whatever the database says", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await recordTrace({
      ...CHAT,
      model: HAIKU,
      // Too big for an integer column.
      usage: { inputTokens: 1e15 },
    });
    expect(log).toHaveBeenCalledOnce();
    expect(await rows()).toEqual([]);
    log.mockRestore();
  });
});

describe("errorName", () => {
  it("names the error without its message", () => {
    expect(errorName(new TypeError("a secret"))).toBe("TypeError");
    expect(errorName("a secret")).toBe("Error");
  });

  it("keeps a simulated outage's reason, which names only the model", () => {
    expect(errorName(simulatedOutage("claude-haiku-5-5"))).toBe(
      "Simulated outage of claude-haiku-5-5",
    );
  });
});

describe("traceSummary", () => {
  it("adds up the last hours: totals, callers, prompts and the latest", async () => {
    const usage = { inputTokens: 1_000_000, outputTokens: 0 };
    const call = { model: HAIKU, usage, name: "chat" };
    await recordTrace({ ...call, ...CHAT, ms: 100 });
    await recordTrace({ ...call, ...CHAT, ms: 300 });
    await recordTrace({ ...call, caller: "api", name: "intake", ms: 200 });
    await recordTrace({
      caller: "terminal",
      name: "chat",
      model: "unlisted",
      usage: { inputTokens: 5 },
      error: "Error",
    });
    // One from 2 days ago: not in the last 24 hours.
    await recordTrace({ ...call, caller: "old", ms: 9000 });
    await query(
      "UPDATE traces SET at = at - interval '2 days' WHERE caller = 'old'",
    );

    const summary = await traceSummary(24);

    expect(summary.totals).toMatchObject({ calls: 4, errors: 1, cached: 0 });
    expect(summary.totals.dollars).toBeCloseTo(0.3);
    expect(summary.totals.p50).toBe(200);
    expect(summary.totals.p95).toBeCloseTo(290);
    expect(summary.callers.map((t) => [t.caller, t.calls])).toEqual([
      ["visitor-1", 2],
      ["api", 1],
      ["terminal", 1],
    ]);
    expect(summary.callers.reduce((sum, t) => sum + t.dollars, 0)).toBeCloseTo(
      summary.totals.dollars,
    );
    expect(summary.prompts).toMatchObject([
      { prompt: "workbot/system@2", calls: 2, p50: 200 },
    ]);
    expect(summary.latest.map((t) => t.caller)).toEqual([
      "terminal",
      "api",
      "visitor-1",
      "visitor-1",
    ]);
    expect(summary.latest[0]).toMatchObject({
      dollars: null,
      ms: null,
      ok: false,
    });
  });

  it("gives a visitor's short label, never the id that is their cookie", async () => {
    const id = "7f3a0c9e-1111-4222-8333-444455556666";
    await recordTrace({ caller: id, name: "chat", model: HAIKU, usage: {} });
    const summary = await traceSummary(24);
    expect(summary.callers[0].caller).toBe("Visitor 7f3a");
    expect(summary.latest[0].caller).toBe("Visitor 7f3a");
    expect(JSON.stringify(summary)).not.toContain(id);
  });

  it("answers zeros when there are no calls", async () => {
    expect(await traceSummary(24)).toEqual({
      totals: {
        calls: 0,
        errors: 0,
        dollars: 0,
        cached: 0,
        p50: null,
        p95: null,
      },
      callers: [],
      prompts: [],
      latest: [],
    });
  });
});

describe("spend", () => {
  const usage = { inputTokens: 1_000_000, outputTokens: 0 };
  const call = { model: HAIKU, usage, name: "chat" };
  const since = new Date(Date.now() - 3_600_000);

  async function record() {
    await recordTrace({ ...call, caller: "run", ms: 100 });
    await recordTrace({ ...call, caller: "run", name: "summary", ms: 300 });
    await recordTrace({ ...call, caller: "other", ms: 900 });
    await recordTrace({ ...call, caller: "run", ms: 9000 });
    await query(
      "UPDATE traces SET at = at - interval '2 hours' WHERE ms = 9000",
    );
  }

  it("sums a caller's calls since a moment, with their p95", async () => {
    await record();
    const bill = await spend({ caller: "run" }, since);
    expect(bill.calls).toBe(2);
    expect(bill.dollars).toBeCloseTo(0.2);
    expect(bill.p95).toBeCloseTo(290);
  });

  it("narrows the bill to a name", async () => {
    await record();
    const bill = await spend({ caller: "run", name: "summary" }, since);
    expect(bill.calls).toBe(1);
    expect(bill.dollars).toBeCloseTo(0.1);
    expect(bill.p95).toBe(300);
  });

  it("answers zeros with no calls", async () => {
    expect(await spend({ caller: "run" }, since)).toEqual({
      calls: 0,
      dollars: 0,
      p95: null,
    });
  });
});
