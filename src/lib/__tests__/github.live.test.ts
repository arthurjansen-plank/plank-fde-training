import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { query } from "@/lib/db";
import {
  githubConnect,
  githubEnabled,
  githubRepo,
  githubTools,
} from "@/lib/github";
import { withMcp } from "@/lib/mcp";

// The ticket tools on the real GitHub: run with npm run test:live. It needs
// GITHUB_TOKEN and GITHUB_REPO, and skips without them. It files one issue,
// then closes it through the server's own issue_write, which no product tool
// exposes.

describe.skipIf(!githubEnabled())("the ticket tools on GitHub", () => {
  it("files once per key, comments once, and the test closes the issue", async () => {
    const [, file, comment] = githubTools();
    const key = `live-${randomUUID()}`;
    const input = {
      title: `WorkBot live test ${key}`,
      body: "Made by the live test; it closes this issue.",
      key,
    };

    const first = await file.run(input);
    const number = Number(/#(\d+)/.exec(first)?.[1]);
    try {
      expect(number).toBeGreaterThan(0);
      const again = await file.run(input);
      expect(again).toContain(`#${number}`);
      expect(again).toMatch(/already/);

      const note = { number, text: "A live comment.", key: `${key}-c` };
      expect(await comment.run(note)).toContain(`#${number}`);
      expect(await comment.run(note)).toMatch(/already/);
    } finally {
      if (number > 0) {
        const { owner, repo } = githubRepo();
        await withMcp(githubConnect, (mcp) =>
          mcp.call("issue_write", {
            method: "update",
            owner,
            repo,
            issue_number: number,
            state: "closed",
          }),
        );
      }
      await query("DELETE FROM filings WHERE key LIKE $1", [`${key}%`]);
    }
  });
});
