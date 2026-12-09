import { beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";

import { clearNotes, listNotes } from "@/lib/notes";
import {
  availableTools,
  calculator,
  inputJsonSchema,
  saveNoteTool,
  tool,
} from "@/lib/tools";

describe("the tool registry", () => {
  it("holds calculator, save_note and read_url, with unique snake_case names", () => {
    const names = availableTools({}).map((t) => t.name);
    expect(names).toEqual(["calculator", "save_note", "read_url"]);
    for (const name of names) expect(name).toMatch(/^[a-z][a-z_]*$/);
  });

  it("adds web_search only when a Brave key is set", () => {
    const names = availableTools({ braveSearchKey: "k" }).map((t) => t.name);
    expect(names).toEqual([
      "calculator",
      "save_note",
      "read_url",
      "web_search",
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
    for (const t of availableTools({ braveSearchKey: "k" })) {
      expect(inputJsonSchema(t)).not.toHaveProperty("$schema");
    }
  });

  it("says when to call each tool, not only what it does", () => {
    expect(calculator.description).toContain("Call it for any calculation");
    expect(saveNoteTool.description).toContain("Call it when");
    for (const t of availableTools({ braveSearchKey: "k" })) {
      expect(t.description).toMatch(/Call it (when|for)/);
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
