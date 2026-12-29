import { beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";

import { clearNotes, listNotes } from "@/lib/notes";
import { inputJsonSchema, tool } from "@/lib/tool";
import {
  calculator,
  customerTools,
  employeeTools,
  readUrlTool,
  saveNoteTool,
  webSearchTool,
} from "@/lib/tools";

describe("the tool sets", () => {
  it("gives employees the knowledge tools, calculator, read_url and save_note, with unique snake_case names", () => {
    const names = employeeTools({ tickets: false }).map((t) => t.name);
    expect(names).toEqual([
      "find",
      "ls",
      "cat",
      "grep",
      "calculator",
      "read_url",
      "save_note",
    ]);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name).toMatch(/^[a-z][a-z_]*$/);
  });

  it("adds the ticket tools only with a repository", () => {
    expect(
      employeeTools({ tickets: true })
        .map((t) => t.name)
        .slice(-3),
    ).toEqual(["find_ticket", "file_ticket", "comment_on_ticket"]);
    expect(employeeTools({ tickets: false }).map((t) => t.name)).not.toContain(
      "find_ticket",
    );
  });

  it("adds web_search for employees only when a Brave key is set", () => {
    const names = employeeTools({ braveSearchKey: "k", tickets: false }).map(
      (t) => t.name,
    );
    expect(names.at(-1)).toBe("web_search");
  });

  it("gives customers the knowledge tools, calculator and read_url: no notes, no web search", () => {
    expect(customerTools().map((t) => t.name)).toEqual([
      "find",
      "ls",
      "cat",
      "grep",
      "calculator",
      "read_url",
    ]);
  });

  it("gives each tool an object JSON Schema with its required fields", () => {
    expect(inputJsonSchema(calculator)).toMatchObject({
      type: "object",
      properties: { expression: { type: "string" } },
      required: ["expression"],
    });
    expect(inputJsonSchema(saveNoteTool)).toMatchObject({
      type: "object",
      required: ["text"],
    });
    for (const t of employeeTools({ braveSearchKey: "k", tickets: false })) {
      expect(inputJsonSchema(t)).not.toHaveProperty("$schema");
    }
  });

  it("says when to call each tool, not only what it does", () => {
    expect(calculator.description).toContain("Call it for any calculation");
    expect(saveNoteTool.description).toContain("Call it when");
    for (const t of employeeTools({ braveSearchKey: "k", tickets: false })) {
      expect(t.description).toMatch(/Call it /);
    }
  });
});

describe("tool()", () => {
  it("runs a sync or async function and returns its text", async () => {
    const echo = tool({
      name: "echo",
      description: "Echoes.",
      input: z.object({ word: z.string() }),
      run: ({ word }) => word.toUpperCase(),
    });
    await expect(echo.run({ word: "hi" })).resolves.toBe("HI");
  });
});

describe("calculator", () => {
  it("answers with the expression and its result", async () => {
    await expect(calculator.run({ expression: "1234 * 5678" })).resolves.toBe(
      "1234 * 5678 = 7006652",
    );
  });

  it("fails with a message that helps the model fix it", async () => {
    await expect(calculator.run({ expression: "1 / 0" })).rejects.toThrow(
      /not a finite number.*Fix the expression/,
    );
  });

  it("refuses an input that doesn't match its schema", () => {
    expect(calculator.input.safeParse({ expr: "1+1" }).success).toBe(false);
  });
});

describe("save_note", () => {
  beforeEach(async () => {
    await clearNotes();
  });

  it("stores the note in the database", async () => {
    const answer = await saveNoteTool.run({ text: "Remember the lease." });
    const [note] = await listNotes();
    expect(note.text).toBe("Remember the lease.");
    expect(answer).toBe(`Saved note ${note.id}.`);
  });
});

describe("read_url's cache", () => {
  it("read_url states the page's age and reads it once", async () => {
    let fetches = 0;
    const read = readUrlTool({
      fetch: async () => {
        fetches += 1;
        return new Response("Opening hours: 9 to 5.", {
          headers: { "content-type": "text/plain" },
        });
      },
      lookup: async () => ["93.184.216.34"],
    });
    const url = "https://example.com/hours";

    const first = await read.run({ url });
    const second = await read.run({ url });

    expect(first).toMatch(/^As of \d{2}:\d{2} UTC:/);
    expect(first).toContain("Opening hours: 9 to 5.");
    expect(second).toBe(first);
    expect(fetches).toBe(1);
  });
});

describe("the web tools and a caller's signal", () => {
  // A fetch that records the signal it got and waits until it aborts.
  function hangingFetch(seen: AbortSignal[]): typeof fetch {
    return (_url, init) =>
      new Promise((_, reject) => {
        const signal = init?.signal;
        if (signal) {
          seen.push(signal);
          signal.addEventListener("abort", () => reject(new Error("aborted")));
        }
      });
  }

  it("aborts read_url's fetch when the caller's signal aborts", async () => {
    const seen: AbortSignal[] = [];
    const read = readUrlTool({
      fetch: hangingFetch(seen),
      lookup: async () => ["93.184.216.34"],
    });
    const caller = new AbortController();
    const running = read.run(
      { url: "https://example.com/" },
      { signal: caller.signal },
    );
    await new Promise((r) => setTimeout(r, 10));
    caller.abort();
    await expect(running).rejects.toThrow();
    expect(seen[0]?.aborted).toBe(true);
  });

  it("aborts web_search's fetch when the caller's signal aborts", async () => {
    const seen: AbortSignal[] = [];
    const search = webSearchTool("key", { fetch: hangingFetch(seen) });
    const caller = new AbortController();
    const running = search.run({ query: "refunds" }, { signal: caller.signal });
    caller.abort();
    await expect(running).rejects.toThrow();
    expect(seen[0]?.aborted).toBe(true);
  });
});
