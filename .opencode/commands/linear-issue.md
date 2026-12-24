---
description: "Turn a task description into Linear tickets for team WB, one per deliverable, each split into sub-issues of up to 2 hours (no fixed number) - a title that says what to do, a short summary, checkable criteria, type, size, course day, a same-day due date and a Figma link when there is a screen - show them for approval, then create them and copy them into the week file in docs/backlog/. Use for /linear-issue <what to do> or when asked to create Linear tickets."
---

<!-- Written by scripts/sync-commands.mjs from .claude/skills/linear-issue/SKILL.md. Edit the skill, then run npm run sync:commands. -->

# /linear-issue <what needs to be done>

Turn `$ARGUMENTS` into one or more Linear issues for team **WB**. If it is
empty, ask what needs to be done.

Today is !`date +%F`. The course days so far: !`ls docs/days | tr '\n' ' '`.
The last ticket in the backlog: !`grep -ho "^## WB-[0-9]*" docs/backlog/week-*.md | sort -t- -k2 -n | tail -1`.

## 1. Understand the request

- Read the request, and any course page, notes or pasted text that came with
  it. Find what someone must **deliver**, not the steps to study.
- A **ticket** is one deliverable, one outcome the owner can check ("the chat
  falls back when a model is down"). Its **sub-issues** are the pieces of work
  that build it, each one PR, small enough to finish in **2 hours at most**.
- There is no fixed number of either: as many tickets as there are
  deliverables, as many sub-issues as a ticket needs. Merge a piece too small
  to stand alone into its neighbor. A ticket that is one piece has no
  sub-issues: the ticket is the piece.
- If the goal or the scope is unclear, ask **one** short question.

## 2. Draft each ticket and its sub-issues

| Field    | Rule                                                                                                                                                                  |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Title    | Imperative, says what to do, under 60 characters: "Add a /cost command to the terminal chat". No ticket id, no "Feature:" prefix.                                     |
| Summary  | 1 to 3 sentences: what it is and why it matters. Plain words. A sub-issue's summary may be one sentence.                                                              |
| Criteria | Each a fact a reviewer can check: a command, a route, a test, a number. Never "works well". A ticket: what the owner checks. A sub-issue: 1 to 3, its own.            |
| Type     | `Feature` (new), `Bug` (something broken, a fix), `Improvement` (better, same behavior).                                                                              |
| Size     | On each piece (a sub-issue, or a ticket without any): `Size: S` up to 30 minutes · `Size: M` up to 2 hours. Bigger is split, never labeled.                           |
| Day      | `Day <n>`, the course day the work belongs to: the next day after the last one in `docs/days/`, unless the request names one.                                         |
| Due date | The day the work starts, for the ticket and every sub-issue: the work is done the same day. A later date only when the owner says the day is full.                    |
| Figma    | A link when the work adds or changes a screen; otherwise `none` (see step 4).                                                                                         |
| Notes    | Optional, one line each: a dependency ("Depends on <title>"), what is out of scope, a risk, a secret that must stay in `.env.local`. Leave it out when there is none. |

A ticket's criteria are covered by its sub-issues' criteria: map each one to a
sub-issue, or mark it for the person (a live run, a decision). Keep the
description short. No headings beyond **Acceptance criteria**, no "Background"
or "Overview", nothing a reviewer would skip.

## 3. Show the drafts and wait

Show every ticket in this shape, then ask with **AskUserQuestion**:
"Criar", "Mudar algo" or "Cancelar". Create nothing before the owner says so.

```markdown
**<Title>** · Feature · Day 6 · due 2026-12-09 · Figma: none

<Summary>

### Acceptance criteria

- [ ] <criterion>

**Sub-issues**

1. **<Title>** · Size: M · <one-sentence summary>
   - [ ] <criterion>
2. **<Title>** · Size: S · depends on 1 · <one-sentence summary>
   - [ ] <criterion>

**Notes:** <notes>
```

## 4. Figma, when there is a screen

Only for an issue that adds or changes a screen, and only after the owner
approves the drafts:

1. Write the screen as one self-contained HTML file, in the app's colors, in
   `docs/design/<kebab-title>.html`.
2. Send it to Figma with the Figma MCP (`html_to_figma`) and put the link in
   the issue.
3. If Figma refuses (plan limit, not signed in), link the HTML file instead
   and say so. Never block the issue on Figma.

## 5. Create the tickets and sub-issues

Use the Linear MCP (`mcp__linear__*`):

- Team **WB**, project **FDE-Project-Demo**, status **Todo**, due date from
  the draft.
- The ticket first. Labels: the type and the day (and the size, when it has no
  sub-issues). If `Day <n>` does not exist yet, create it first, with no group.
- Then each sub-issue, with `parentId` set to the ticket. Labels: the type,
  the size and the day. Its description: its summary and criteria, as
  approved.
- When one piece depends on another, create the first one first and add the
  relation (`blockedBy`), between sub-issues or between tickets.
- No GitHub issue here: `/linear-fleet` files one per sub-issue, with its
  brief, when the work starts.

## 6. Copy them into the backlog

Add one section per ticket to the end of its week's file, `docs/backlog/week-<n>.md`
(days `5n-4` to `5n`, by the ticket's **Day**; a new week starts a new file and a row in
`docs/backlog/README.md`), and a row to that day's table, in the existing format, with the id Linear gave. Its sub-issues are a list under it, each with
its id, size and criteria (they are not sections of their own):

```markdown
## WB-<n>: <Title>

- **Status:** Todo
- **Size:** M (`split` when it has sub-issues)
- **Day:** 6
- **Type:** Feature
- **Due:** 2026-12-09
- **Linear:** <url>
- **Figma:** none

<Summary>

### Acceptance criteria

- [ ] <criterion>

### Sub-issues

- [ ] **WB-<n>** <Title> · Size: M
  - [ ] <criterion>

**Notes:** <notes>
```

Don't commit: AGENTS.md says commit only with the owner's OK.

## 7. Hand back

One line per ticket, `WB-<n> · <Title> · <labels> · due <date> · <url>`, then
one indented line per sub-issue: `WB-<n> · <Title> · Size: <S|M>`.
