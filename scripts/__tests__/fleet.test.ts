import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { overlaps, parseTasks, parseVerdict, unfiled } from "../fleet.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");

const task = (id: string, changes: string[]) => `## ${id}: Do a thing

### Goal

A goal.

### Acceptance criteria

- [ ] A criterion.

### Constraints

None.

### Related code and docs

${changes.map((file) => `- changes: \`${file}\``).join("\n")}
- reads: \`AGENTS.md\`

### Test

Write first, in \`src/lib/__tests__/a.test.ts\`.
`;

describe("parseTasks", () => {
  it("reads the id, title and the files a task changes and reads", () => {
    const [parsed] = parseTasks(task("F01", ["src/lib/a.ts"]));
    expect(parsed).toMatchObject({
      id: "F01",
      title: "Do a thing",
      changes: ["src/lib/a.ts"],
      reads: ["AGENTS.md"],
    });
    expect(parsed.body.startsWith("### Goal")).toBe(true);
  });

  it("refuses a task without a field, a criterion or a changed file", () => {
    expect(() =>
      parseTasks(task("F01", ["a.ts"]).replace("### Test", "### Tests")),
    ).toThrow('F01: missing "### Test"');
    expect(() =>
      parseTasks(task("F02", ["a.ts"]).replace("- [ ] ", "- ")),
    ).toThrow("F02: no acceptance criterion");
    expect(() => parseTasks(task("F03", []))).toThrow('F03: no "- changes:"');
  });
});

describe("parseTasks, strict on files", () => {
  it("refuses a changes line with 2 paths, which would hide one from the overlap check", () => {
    const md = task("F01", ["a.ts"]).replace(
      "- changes: `a.ts`",
      "- changes: `a.ts`, `b.ts`",
    );
    expect(() => parseTasks(md)).toThrow("F01: write one `path`");
  });

  it("refuses a task that changes secrets, CI or the agents' policy", () => {
    for (const file of [
      ".env.local",
      ".github/workflows/ci.yml",
      ".claude/settings.json",
      "package.json",
    ]) {
      expect(() => parseTasks(task("F01", [file]))).toThrow(
        `F01: a fleet task may not change ${file}`,
      );
    }
  });

  it("reads CRLF files, and counts ./a.ts and a.ts as one file", () => {
    const tasks = parseTasks(
      (task("F01", ["./a.ts"]) + task("F02", ["a.ts"])).replace(/\n/g, "\r\n"),
    );
    expect(overlaps(tasks)).toEqual([{ file: "a.ts", ids: ["F01", "F02"] }]);
  });
});

describe("overlaps and unfiled", () => {
  it("names a file 2 tasks change, with both ids", () => {
    const tasks = parseTasks(
      task("F01", ["a.ts", "b.ts"]) + task("F02", ["b.ts"]),
    );
    expect(overlaps(tasks)).toEqual([{ file: "b.ts", ids: ["F01", "F02"] }]);
  });

  it("skips the tasks whose issue already exists", () => {
    const tasks = parseTasks(task("F01", ["a.ts"]) + task("F02", ["b.ts"]));
    const todo = unfiled(tasks, ["F01: Do a thing", "Unrelated issue"]);
    expect(todo.map((t) => t.id)).toEqual(["F02"]);
  });
});

describe("parseVerdict", () => {
  it("approves only on an exact last line", () => {
    expect(parseVerdict("## Review\n- [low] x\n\nVerdict: approve\n")).toBe(
      "approve",
    );
    expect(parseVerdict("Findings\nVerdict: request changes")).toBe(
      "request changes",
    );
  });

  it("counts a missing or malformed verdict as a request for changes", () => {
    for (const review of [
      "",
      "No findings.",
      "**Verdict: approve**",
      "Verdict: approve.",
      "Verdict: approve with comments",
      "Verdict: approve\nP.S. one more thing",
    ]) {
      expect(parseVerdict(review), review).toBe("request changes");
    }
  });
});

describe("docs/fleet-tasks.md", () => {
  const tasks = parseTasks(
    readFileSync(path.join(ROOT, "docs/fleet-tasks.md"), "utf8"),
  );

  it("has 50 tasks, numbered F01 to F50", () => {
    expect(tasks.map((t) => t.id)).toEqual(
      Array.from(
        { length: 50 },
        (_, i) => `F${String(i + 1).padStart(2, "0")}`,
      ),
    );
  });

  it("has no file that 2 tasks change", () => {
    expect(overlaps(tasks)).toEqual([]);
  });

  it("names a test file to write first in every task, among the files it changes", () => {
    for (const t of tasks) {
      const tests = t.changes.filter((f) => /\/__tests__\//.test(f));
      expect(tests, t.id).not.toEqual([]);
      expect(
        tests.some((f) => t.body.split(/^### Test$/m)[1].includes(f)),
        t.id,
      ).toBe(true);
    }
  });

  it("reads files that exist, and changes files whose folder exists", () => {
    for (const t of tasks) {
      for (const file of t.reads) {
        expect(existsSync(path.join(ROOT, file)), `${t.id}: ${file}`).toBe(
          true,
        );
      }
      for (const file of t.changes) {
        const folder = path.dirname(file).replace(/\/__tests__$/, "");
        expect(existsSync(path.join(ROOT, folder)), `${t.id}: ${file}`).toBe(
          true,
        );
      }
    }
  });
});
