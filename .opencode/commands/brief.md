---
description: "Write briefs for small WorkBot tasks an agent can finish alone in one session - one goal, checkable criteria, constraints, the files it changes and reads, and the test to write first - as `##` sections of docs/fleet-tasks.md, the shape fleet issues are filed from. Use for /brief <gap or area>, or when asked to write task briefs or fleet tasks."
---

<!-- Written by scripts/sync-commands.mjs from .claude/skills/brief/SKILL.md. Edit the skill, then run npm run sync:commands. -->

# /brief <gap, file or area>

Turn `$ARGUMENTS` into one or more briefs in `docs/fleet-tasks.md`. If it is
empty, ask what the task is about.

The last task number, across the open batch and the finished ones in `docs/fleet/`:
!`cat docs/fleet/batch-*.md docs/fleet-tasks.md 2>/dev/null | grep -o "^## F[0-9]*" | sort -t F -k2 -n | tail -1`.

## 1. Find a real gap

- Read the code first. A brief cites a file and a behavior you saw there, never
  one you guessed: "`parseDate` in `src/lib/dates.ts` accepts `31/02`".
- A gap is a missing check, a missing test, an unhandled case, a wrong or
  missing doc line, a small rough edge in a page. Not a redesign.
- Check `docs/fleet-tasks.md` (the open batch): a file another task there already **changes** is taken.

## 2. Keep it agent-sized

A task is good when all are true:

- **One goal**, finished in one session (under an hour) without asking anyone.
- **Its own files**: it changes 1 to 3 files, and no other task changes them.
- **A test decides it**: a test that fails today and passes when the work is done.
- **Offline**: no API key, no network, no paid model call. Fake them as the
  repo does (`mockAgentModel`, a `fetch` option).

Split a task that fails one of these; drop one you can't make pass them.

### Prove the file list before you file it

An agent stops at the first file it may not change: a missing `changes:` line
costs the whole task (F71 missed the tables listed in `database.test.ts`; F79
missed 3 invoice fixtures). When a brief changes a **shape** (a Zod schema, an
exported type or signature, a table, a list of tools), find every file that
breaks:

1. **Dry run.** In `../workbot-fleet/_queue` (it has `node_modules`):
   `git checkout --detach origin/main`, make only the shape change, then
   `npx tsc --noEmit` and `npx vitest run`. Every file that fails goes under
   `changes:`. Then `git checkout -- . && git clean -fd src` to undo it.
2. **The lists the compiler can't see.** Grep for them:
   - a new table: tests that list the tables (`database.test.ts`, the schema test);
   - a new field on a record: fixtures that build one (`src/test/`, `__tests__/`);
   - a new tool: `employeeTools` and, when it returns personal data or writes
     to a customer's system, `PRIVATE_TOOLS` in `src/lib/web-chat.ts` (D21);
   - a new route or command named in docs: `src/test/consistency.test.tsx`.
3. Put each found file in the brief with why ("adds `vendor_email: null`").
   More than 3 files is fine when the extra ones are one-line fixes; more
   than that means split the task.

## 3. Write the section

Append it to `docs/fleet-tasks.md` with the next number, in exactly this shape
(the fleet script parses it, and the issue body is the section's text):

```markdown
## F07: <Imperative title under 60 characters>

### Goal

<What is true when it is done, and why it matters. One or two sentences.>

### Acceptance criteria

- [ ] <One outcome per line that passes or fails: a test name, a return value, a status code.>
- [ ] `npm run check` passes.

### Constraints

<What must not change: other files, public behavior, cost. "Change only the files below.">

### Related code and docs

- changes: `src/lib/dates.ts`
- changes: `src/lib/__tests__/dates.test.ts`
- reads: `AGENTS.md`

### Test

Write first, in `src/lib/__tests__/dates.test.ts`: "rejects 31/02" expects
`parseDate("31/02")` to throw. It fails today because <the behavior you saw>.
```

Rules for the fields:

- `changes:` lines name every file the task may write, tests included (tests go
  in a `__tests__/` folder beside the code). `reads:` lines are context only.
- The **Test** names the file, the test's name, what it expects, and why it
  fails today.
- Never copy a secret, a token, a value from a `.env` file or customer data into a brief: the brief
  becomes a GitHub issue. Name the variable or the file instead.
- A fleet task never changes `.env*`, `.github/`, `.claude/`, `.codex/`, `.opencode/`, `.mcp.json`,
  `opencode.jsonc` or `package.json`: the fleet script refuses it.
- Plain words, short sentences, house style (`brain/style/writing.md`).
  No ticket ids in code.

## 4. Hand back

One line per brief: `F<n> · <title> · changes <files>`.
