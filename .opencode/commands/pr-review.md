---
description: "Review a WorkBot pull request (or the current branch) with the bug-hunter, performance-reviewer, security-reviewer and brief-reviewer agents in parallel, then merge their findings into one review grouped by severity, ending with one line a script reads - Verdict: approve or Verdict: request changes. Use for /pr-review [number]."
---

<!-- Written by scripts/sync-commands.mjs from .claude/skills/pr-review/SKILL.md. Edit the skill, then run npm run sync:commands. -->

# /pr-review [number]

Review the changes with the four review agents, then write one review.

## 1. Pick the diff command

- `$ARGUMENTS` is a pull request number (digits only, like `21`): the diff
  command is `gh pr diff <number>`.
- `$ARGUMENTS` is empty: the diff command is `git diff main...HEAD` (this
  branch's changes since it left `main`).
- Anything else: ask for a PR number. Never put other text into a command.

Run the command once yourself. If the diff is empty, say there is nothing to
review and stop. Otherwise note which files changed.

**The brief** is the issue the PR closes: `gh pr view <number> --json
closingIssuesReferences --jq '.closingIssuesReferences[0].number // empty'` (for the
branch, leave out the number). Empty output: there is no brief.

## 2. Run the four agents in parallel

Start `bug-hunter`, `performance-reviewer`, `security-reviewer` and
`brief-reviewer` at the same time, in one message. `brief-reviewer` gets one
more line: `The brief is issue #<n>.` (or `There is no brief.`). Give each the same short prompt and **don't paste the
diff**: each agent runs the command itself.

```text
Review this change. Get the diff by running: <the diff command>
Read the changed files around each change for context.
Answer in your format, findings only.
```

Wait for all four before writing.

## 3. Write one review

Start with **the brief**: `brief-reviewer`'s lines, one per criterion, as it
wrote them (or "No brief to check."). Then merge the other three answers:

- **Group by severity**: Critical, High, Medium, Low. Leave out an empty
  group.
- **Merge duplicates**: when two agents flag the same file and line, or the
  same problem, keep one finding, the higher severity and the clearer fix,
  and list both agents.
- Keep each finding to one line, with a project-relative path:

  ```text
  - `src/app/api/x/route.ts:12` - body used before Zod validates it - Fix: call safeParse first (bug-hunter, security-reviewer)
  ```

- Add nothing the agents didn't find, and don't drop a finding because you
  disagree: mark it `(disputed: <why>)` instead.

## 4. End with a verdict

The last line of the review is exactly one of these, with nothing else on it
(no bold, no period), because `scripts/fleet.mjs` reads it:

- `Verdict: request changes` when any finding is Critical or High, or any
  criterion is `[not met]` or `[met but untested]`, or a constraint is broken,
  or the PR is labeled `fleet` and has no brief.
- `Verdict: approve` otherwise. Medium and Low findings stay in the review
  as comments.

Write it as plain text, not in backticks or bold, and put nothing after it
(no fence, no rule, no sign-off). The review ends like this:

```text
- `src/lib/a.ts:3` - a Low finding - Fix: one line (bug-hunter)

Verdict: approve
```

## Rules

- Read only. Don't edit files, commit, push, or post the review to GitHub
  unless the owner asks.
- If an agent fails or doesn't answer, say which one in the review and judge
  the verdict on the others; if `brief-reviewer` fails on a PR that has a
  brief, the verdict is `request changes`.
