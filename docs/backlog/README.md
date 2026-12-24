# WorkBot backlog

A copy of the WorkBot tickets in Linear (team **WB**, project
**FDE-Project-Demo**), so a Claude Code session can read a ticket without
Linear access. Linear is the source of truth: when a ticket changes there,
update it here in the same pull request.

The tickets are split by course week, 5 days a file: `week-<n>.md` holds
days `5n-4` to `5n`, in its day tables, then one `##` section per ticket,
headed by its ID. A ticket goes in the week of its **Day**. Read one by its path:

- Link: `docs/backlog/week-1.md#wb-19-intake-form-requestsnew`
- Shell: `sed -n '/^## WB-19:/,/^## WB-/p' docs/backlog/week-*.md`

Sizes: **S** is under an hour, **M** is 2 to 4 hours, **L** is 6 hours or
more. A ticket with a
screen links its Figma frame, Figma's name for the design of one screen.

Our numbers differ from the course's reference run, because the Day 3
tickets were created last. Each ticket's notes name the course ticket it
matches.

| Week                | Days          | Tickets     |
| ------------------- | ------------- | ----------- |
| [Week 1](week-1.md) | Days 1 to 5   | 26          |
| [Week 2](week-2.md) | Days 6 to 10  | 22          |
| [Week 3](week-3.md) | Days 11 to 15 | 20          |
| [Week 4](week-4.md) | Days 16 to 20 | 19          |
| [Week 5](week-5.md) | Days 21 to 25 | 26          |
| [Week 6](week-6.md) | Days 26 to 30 | 3           |
| Week 7              | Days 31 to 35 | not started |
| Week 8              | Days 36 to 40 | not started |
