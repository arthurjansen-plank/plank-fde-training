# The company brain

What stays true from task to task: what WorkBot is, why it was built this way, who it is for, and how we
write. An agent reads this index first, then only the note its task needs, by path. Nothing here is loaded
into every prompt.

This is not the knowledge base. `content/knowledge/` holds Fieldstone Supply's own documents, which
WorkBot's assistant answers from. The brain is for the people and agents who build WorkBot.

## Index

| Note                                                             | What it answers                                          | Reviewed   |
| ---------------------------------------------------------------- | -------------------------------------------------------- | ---------- |
| [product/workbot.md](product/workbot.md)                         | What WorkBot has, who uses each part, what it doesn't do | 2026-12-24 |
| [architecture/decisions.md](architecture/decisions.md)           | Each decision (D1…), its cost and how to reverse it      | 2026-12-24 |
| [architecture/principles.md](architecture/principles.md)         | The 7 principles, a test for each, and the 4 questions   | 2026-12-24 |
| [customers/fieldstone-supply.md](customers/fieldstone-supply.md) | The customer: its teams, documents, asks and promises    | 2026-12-23 |
| [style/writing.md](style/writing.md)                             | How we write docs, PRs, commits and the app's text       | 2026-12-18 |
| [style/code.md](style/code.md)                                   | How we write code here, beyond what the linters check    | 2026-12-18 |

The architecture itself, with its diagram, is [docs/architecture.md](../docs/architecture.md).

## Keeping it current

- **Review:** whoever changes what a note describes updates the note and its Reviewed date in this index,
  in the same pull request.
- **Retention:** a note not reviewed for 90 days moves to `archive/`, and its row moves to a list of archived
  notes at the end of this file. Read an archived note as history, not as fact.
- **Decisions are never archived.** A reversed decision is marked superseded in place, with the date and the
  number of the decision that replaced it.

## Adding a note

1. One subject per note, in the folder it belongs to: `product/`, `architecture/`, `customers/`, `style/`.
2. Lead with the answer; keep it under a page; link the code or doc it describes instead of copying it.
3. Add its row to the index, with today's date as Reviewed.
4. A new decision is a new number at the end of `architecture/decisions.md`. Numbers are never reused.

## Archived

None yet.
