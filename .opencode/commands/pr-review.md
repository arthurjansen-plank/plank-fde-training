---
description: "Review a WorkBot pull request (or the current branch) with the bug-hunter, performance-reviewer and security-reviewer agents in parallel, then merge their findings into one review grouped by severity, with a verdict. Use for /pr-review [number]."
---

<!-- Written by scripts/sync-commands.mjs from .claude/skills/pr-review/SKILL.md. Edit the skill, then run npm run sync:commands. -->

# /pr-review [number]

Review the changes with the three review agents, then write one review.

## 1. Pick the diff command

- `$ARGUMENTS` is a pull request number (digits only, like `21`): the diff
  command is `gh pr diff <number>`.
- `$ARGUMENTS` is empty: the diff command is `git diff main...HEAD` (this
  branch's changes since it left `main`).
- Anything else: ask for a PR number. Never put other text into a command.

Run the command once yourself. If the diff is empty, say there is nothing to
review and stop. Otherwise note which files changed.

## 2. Run the three agents in parallel

Start `bug-hunter`, `performance-reviewer` and `security-reviewer` at the same
time, in one message. Give each the same short prompt and **don't paste the
diff**: each agent runs the command itself.

```text
Review this change. Get the diff by running: <the diff command>
Read the changed files around each change for context.
Answer in your format, findings only.
```

Wait for all three before writing.

## 3. Write one review

Merge the three answers:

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

One line, the last line of the review:

- **Verdict: approve**: no findings, or only Low ones.
- **Verdict: approve with comments**: Medium findings, none higher.
- **Verdict: request changes**: any Critical or High finding.

## Rules

- Read only. Don't edit files, commit, push, or post the review to GitHub
  unless the owner asks.
- If an agent fails or doesn't answer, say which one in the review and judge
  the verdict on the others.
