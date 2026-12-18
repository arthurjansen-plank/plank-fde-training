import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  briefFor,
  ciOf,
  type Entry,
  MAX_STARTS,
  overlaps,
  parseTasks,
  parseVerdict,
  plan,
  readCloudStart,
  stateOf,
  unfiled,
} from "../fleet.mjs";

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

describe("briefFor", () => {
  const task = { issue: 42, title: "F07: Refuse a zero limit" };

  it("names the issue, the branch, the test first, the check and one commit that closes it", () => {
    const brief = briefFor({ ...task, lane: "local", sessionId: "abc" });
    expect(brief).toContain("gh issue view 42");
    expect(brief).toContain("fleet/42");
    expect(brief).toContain("Write the test the issue names first");
    expect(brief).toContain("see it fail");
    expect(brief).toContain("npm run check");
    expect(brief).toContain("Make one commit");
    expect(brief).toContain("Closes #42");
  });

  it("asks a local agent for the PR with its session id, and a cloud agent only for the branch", () => {
    const local = briefFor({
      ...task,
      lane: "local",
      sessionId: "abc",
      version: "2.1.352",
    });
    expect(local).toContain("gh pr create");
    expect(local).toContain("| Claude Code | 2.1.352 | sonnet | abc |");
    const cloud = briefFor({ ...task, lane: "cloud" });
    expect(cloud).not.toContain("gh pr create");
    expect(cloud).toContain("Don't open a pull request");
  });
});

describe("plan", () => {
  const tasks = [1, 2, 3, 4, 5].map((n) => ({
    issue: n,
    id: `F0${n}`,
    title: "t",
  }));
  const entry = (issue: number, more: Partial<Entry>): Entry => ({
    id: `F0${issue}`,
    issue,
    lane: "local",
    starts: 1,
    startedAt: 0,
    ...more,
  });

  it("fills the local slots first, then the cloud ones", () => {
    expect(plan(tasks, {}, { local: 2, cloud: 2 })).toEqual([
      { issue: 1, lane: "local" },
      { issue: 2, lane: "local" },
      { issue: 3, lane: "cloud" },
      { issue: 4, lane: "cloud" },
    ]);
  });

  it("counts running agents against their lane and skips done ones", () => {
    const state = {
      1: entry(1, { running: true }),
      2: entry(2, { done: true }),
      3: entry(3, { lane: "cloud", running: true }),
    };
    expect(plan(tasks, state, { local: 1, cloud: 2 })).toEqual([
      { issue: 4, lane: "cloud" },
    ]);
  });

  it("retries a failed start next round, up to the limit", () => {
    const state = {
      1: entry(1, { error: "boom" }),
      2: entry(2, { error: "boom", starts: MAX_STARTS }),
    };
    expect(
      plan(tasks, state, { local: 2, cloud: 0 }).map((s) => s.issue),
    ).toEqual([1, 3]);
  });
});

describe("readCloudStart", () => {
  it("reads the session id from its link, through terminal codes", () => {
    expect(
      readCloudStart(
        "\x1b[1mCreated\x1b[0m https://claude.ai/code/session_01AbC-x9 \n",
      ),
    ).toEqual({ ok: true, id: "session_01AbC-x9" });
  });

  it("knows the upload prompt as the terminal really draws it, without spaces", () => {
    const start = readCloudStart(
      "^D78\nUploadthisrepositorytoAnthropic?\n\x1b[2CNo,don'tstartthesession",
    );
    expect(start.ok || start.error).toMatch(/connect the repo/);
  });

  it("says why when the cloud asks to upload the local repository", () => {
    const start = readCloudStart(
      "Upload this repository to Anthropic?\nNo, don't start the session",
    );
    expect(start).toMatchObject({ ok: false });
    expect(start.ok || start.error).toMatch(/connect the repo/);
  });
});

describe("stateOf and ciOf", () => {
  const base: Entry = {
    id: "F01",
    issue: 1,
    lane: "cloud",
    starts: 1,
    startedAt: 0,
  };

  it("reads queued, running with minutes, PR with CI, merged and failed", () => {
    expect(stateOf(undefined, undefined)).toBe("queued");
    expect(stateOf({ ...base, running: true }, undefined, 7 * 60000)).toBe(
      "cloud 7m",
    );
    expect(stateOf(base, { number: 9, state: "OPEN", ci: "CI pass" })).toBe(
      "PR #9 CI pass",
    );
    expect(stateOf(base, { number: 9, state: "MERGED", ci: "CI pass" })).toBe(
      "merged",
    );
    expect(stateOf({ ...base, exited: true }, undefined)).toBe("failed");
    expect(
      stateOf({ ...base, starts: MAX_STARTS, error: "x" }, undefined),
    ).toBe("failed");
    expect(stateOf({ ...base, error: "x" }, undefined)).toBe("queued (retry)");
  });

  it("sums a CI rollup in one word", () => {
    expect(ciOf([])).toBe("no CI");
    expect(ciOf([{ conclusion: "SUCCESS" }, { state: "SUCCESS" }])).toBe(
      "CI pass",
    );
    expect(ciOf([{ conclusion: "SUCCESS" }, { status: "IN_PROGRESS" }])).toBe(
      "CI pending",
    );
    expect(ciOf([{ conclusion: "FAILURE" }, { status: "IN_PROGRESS" }])).toBe(
      "CI fail",
    );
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
