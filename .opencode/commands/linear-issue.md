---
description: "Turn a task description into clear Linear issues for team WB - a title that says what to do, a short summary, 2 to 4 acceptance criteria, type, size, course day, due date and a Figma link when there is a screen - show them for approval, then create them and copy them into docs/backlog.md. Use for /linear-issue <what to do> or when asked to create Linear tickets."
---

<!-- Written by scripts/sync-commands.mjs from .claude/skills/linear-issue/SKILL.md. Edit the skill, then run npm run sync:commands. -->

# /linear-issue <what needs to be done>

Turn `$ARGUMENTS` into one or more Linear issues for team **WB**. If it is
empty, ask what needs to be done.

Today is !`date +%F`. The course days so far: !`ls docs/days | tr '\n' ' '`.
The last ticket in the backlog: !`grep -o "^## WB-[0-9]*" docs/backlog.md | tail -1`.

## 1. Understand the request

- Read the request, and any course page, notes or pasted text that came with
  it. Find what someone must **deliver**, not the steps to study.
- One issue is one PR-sized change, one deliverable a reviewer can check.
  Split a request that holds several; merge pieces too small to stand alone.
- If the goal or the scope is unclear, ask **one** short question.

## 2. Draft each issue

| Field    | Rule                                                                                                                                                                  |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Title    | Imperative, says what to do, under 60 characters: "Add a /cost command to the terminal chat". No ticket id, no "Feature:" prefix.                                     |
| Summary  | 1 to 3 sentences: what it is and why it matters. Plain words.                                                                                                         |
| Criteria | **2 to 4**, each a fact a reviewer can check: a command, a route, a test, a number. Never "works well".                                                               |
| Type     | `Feature` (new), `Bug` (something broken, a fix), `Improvement` (better, same behavior).                                                                              |
| Size     | `Size: S` under an hour · `Size: M` 2 to 4 hours · `Size: L` 6 hours or more, most of the day.                                                                        |
| Day      | `Day <n>`, the course day the work belongs to: the next day after the last one in `docs/days/`, unless the request names one.                                         |
| Due date | When you expect it done. Work is daily: S and M are due the day they start; an L, or several issues that add up past 8 hours, may run to the next working day.        |
| Figma    | A link when the issue adds or changes a screen; otherwise `none` (see step 4).                                                                                        |
| Notes    | Optional, one line each: a dependency ("Depends on <title>"), what is out of scope, a risk, a secret that must stay in `.env.local`. Leave it out when there is none. |

Keep the description short. No headings beyond **Acceptance criteria**, no
"Background" or "Overview", nothing a reviewer would skip.

## 3. Show the drafts and wait

Show every issue in this shape, then ask with **AskUserQuestion**:
"Criar", "Mudar algo" or "Cancelar". Create nothing before the owner says so.

```markdown
**<Title>** · Feature · Size: M · Day 6 · due 2026-12-09 · Figma: none

<Summary>

### Acceptance criteria

- [ ] <criterion>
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

## 5. Create the issues

Use the Linear MCP (`mcp__linear__*`):

- Team **WB**, project **FDE-Project-Demo**, status **Todo**.
- Labels: the type, the size and the day. If `Size: L` or `Day <n>` does not
  exist yet, create it first, with no group (`Size: L`: "6 hours or more").
- Due date: the date from the draft.
- Description: the summary, the criteria and the notes, exactly as approved.
- When one issue depends on another, create the first one first and add the
  relation.

## 6. Copy them into the backlog

Add one section per issue to the end of `docs/backlog.md`, in the existing
format, with the id Linear gave:

```markdown
## WB-<n>: <Title>

- **Status:** Todo
- **Size:** M
- **Day:** 6
- **Type:** Feature
- **Due:** 2026-12-09
- **Linear:** <url>
- **Figma:** none

<Summary>

### Acceptance criteria

- [ ] <criterion>

**Notes:** <notes>
```

Don't commit: AGENTS.md says commit only with the owner's OK.

## 7. Hand back

One line per issue: `WB-<n> · <Title> · <labels> · due <date> · <url>`.
