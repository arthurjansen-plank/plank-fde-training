import { beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";

import { browseSiteTool } from "@/lib/browse-site";
import { newNotebook, researchTools } from "@/lib/frameworks/tools";
import { saveFindingTool, writeReportTool } from "@/lib/investigate";
import { clearNotes, listNotes } from "@/lib/notes";
import { inputJsonSchema, tool } from "@/lib/tool";
import {
  calculator,
  customerTools,
  employeeTools,
  readUrlTool,
  saveNoteTool,
  toolsFor,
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
      "find_contact",
    ]);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name).toMatch(/^[a-z][a-z_]*$/);
  });

  it("adds the ticket tools only with a repository", () => {
    expect(
      employeeTools({ tickets: true })
        .map((t) => t.name)
        .slice(-4),
    ).toEqual([
      "find_ticket",
      "file_ticket",
      "comment_on_ticket",
      "find_contact",
    ]);
    expect(employeeTools({ tickets: false }).map((t) => t.name)).not.toContain(
      "find_ticket",
    );
  });

  it("adds web_search for employees only when a Brave key is set", () => {
    const names = employeeTools({ braveSearchKey: "k", tickets: false }).map(
      (t) => t.name,
    );
    expect(names.slice(-2)).toEqual(["web_search", "find_contact"]);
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

describe("toolsFor", () => {
  const options = { braveSearchKey: "k", tickets: true, embedder: null };
  const names = (role: Parameters<typeof toolsFor>[0]) =>
    toolsFor(role, options).map((t) => t.name);

  it("offers public only the customer documents, the calculator and public pages", async () => {
    expect(names("public")).toEqual([
      "find",
      "ls",
      "cat",
      "grep",
      "calculator",
      "read_url",
      "web_search",
    ]);
    const ls = toolsFor("public", options).find((t) => t.name === "ls")!;
    expect(ls.access).toBe("public");
    await expect(ls.run({ path: "it" })).rejects.toThrow(/Nothing at/);
  });

  it("gives the knowledge tools viewer over every section, public over the customer's", () => {
    const knowledge = ["find", "ls", "cat", "grep"];
    const accessOf = (tools: { name: string; access: string }[]) =>
      tools.filter((t) => knowledge.includes(t.name)).map((t) => t.access);
    expect(accessOf(employeeTools({ tickets: false }))).toEqual([
      "viewer",
      "viewer",
      "viewer",
      "viewer",
    ]);
    expect(accessOf(customerTools())).toEqual([
      "public",
      "public",
      "public",
      "public",
    ]);
  });

  it("offers a viewer no tool that writes", () => {
    expect(names("viewer")).toEqual([
      "find",
      "ls",
      "cat",
      "grep",
      "calculator",
      "read_url",
      "web_search",
      "find_ticket",
      "find_contact",
    ]);
  });

  it("offers an agent and an admin every employee tool", () => {
    const all = employeeTools(options).map((t) => t.name);
    expect(names("agent")).toEqual(all);
    expect(names("admin")).toEqual(all);
  });
});

describe("each tool's access", () => {
  it("lets a viewer save findings and write reports, and only an agent browse", () => {
    expect(saveFindingTool([]).access).toBe("viewer");
    expect(writeReportTool.access).toBe("viewer");
    expect(browseSiteTool({ model: "unused" }).access).toBe("agent");
  });

  it("gives the research loop's own tools to a viewer", () => {
    const tools = researchTools(newNotebook(), { embedder: null });
    expect(tools.map((t) => [t.name, t.access])).toEqual([
      ["web_search", "viewer"],
      ["read_url", "viewer"],
      ["save_finding", "viewer"],
      ["write_report", "viewer"],
    ]);
  });
});

describe("tool()", () => {
  it("does not compile without an access", () => {
    // `npm run typecheck` fails here if access ever becomes optional.
    // @ts-expect-error access is required
    const unlabeled = tool({
      name: "unlabeled",
      description: "Says nothing about who may call it.",
      input: z.object({}),
      run: () => "",
    });
    expect(unlabeled.access).toBeUndefined();
  });

  it("runs a sync or async function and returns its text", async () => {
    const echo = tool({
      name: "echo",
      description: "Echoes.",
      access: "public",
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

  it("keeps a page for an hour and states when it was fetched", async () => {
    let time = Date.parse("2026-03-01T23:00:00Z");
    let fetches = 0;
    const read = readUrlTool({
      now: () => time,
      fetch: async () => {
        fetches += 1;
        return new Response(`Version ${fetches}.`, {
          headers: { "content-type": "text/plain" },
        });
      },
      lookup: async () => ["93.184.216.34"],
    });
    const url = "https://example.com/versions";
    await read.run({ url });

    // 60 minutes on, past midnight: a hit, so the date is stated too.
    time = Date.parse("2026-03-02T00:00:00Z");
    const hit = await read.run({ url });
    expect(hit).toMatch(/^As of 2026-03-01 23:00 UTC:/);
    expect(hit).toContain("Version 1.");
    expect(fetches).toBe(1);

    time += 1;
    await expect(read.run({ url })).resolves.toContain("Version 1.");
    await new Promise((done) => setTimeout(done, 10));
    expect(fetches).toBe(2);

    const fresh = await read.run({ url });
    expect(fresh).toMatch(/^As of 00:00 UTC:/);
    expect(fresh).toContain("Version 2.");
  });

  it("cuts a long title", async () => {
    const read = readUrlTool({
      fetch: async () =>
        new Response(`<title>${"t".repeat(1_000)}</title><p>Body</p>`, {
          headers: { "content-type": "text/html" },
        }),
      lookup: async () => ["93.184.216.34"],
    });

    const answer = await read.run({ url: "https://example.com/long-title" });
    // The second line is the title; the page's text repeats it in full.
    expect(answer.split("\n")[1]).toBe("t".repeat(300));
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
