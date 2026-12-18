# Knowledge base (content/knowledge/)

Fieldstone Supply's knowledge base: 52 Markdown documents that people and
agents search. `src/lib/knowledge.ts` is the only code that reads them;
`src/lib/policies.ts` is a view of the `policies` section for the `/policies`
pages.

## Sections

One folder per section. A document's path is `<section>/<slug>`, such as
`policies/refunds`.

| Section    | What it holds                                                      | Who may read it |
| ---------- | ------------------------------------------------------------------ | --------------- |
| `policies` | Company rules, each also a page at `/policies/<slug>`              | Customers too   |
| `manuals`  | How support, finance and the warehouse do their work, step by step | Employees       |
| `it`       | Guides to laptops, accounts, the VPN and other tools               | Employees       |
| `faq`      | Customers' questions and their answers                             | Customers too   |
| `people`   | Pay, benefits, reviews and joining or leaving                      | Employees       |

"Customers too" sections are what the public web chat may search; write
nothing in them a customer must not see.

## Files

- One document per file, named `<slug>.md`: lowercase words joined by hyphens.
  Other names, and files outside a section folder, fail the tests.
- Every `.md` file in a section folder is a document. Only this `AGENTS.md`
  and its `CLAUDE.md` sit at the root.

## Front matter

Each file starts with YAML between two `---` lines, with exactly these 4
fields. `DocumentFrontMatter` in `src/lib/knowledge.ts` checks them, and an
unknown field is an error.

| Field     | What it holds                                        | Example                         |
| --------- | ---------------------------------------------------- | ------------------------------- |
| `title`   | The document's name, unique in the knowledge base    | `Connecting to the company VPN` |
| `summary` | One sentence on what it covers, under 160 characters | `When you need the VPN...`      |
| `owner`   | The team that keeps it up to date                    | `IT`                            |
| `updated` | The day it last changed, as `YYYY-MM-DD`             | `2026-09-25`                    |

## Headings must stand on their own

Search returns one `##` section at a time, with only the document's title
beside it. So each heading says what is under it without the rest of the
page: "Hotels and nightly limits", not "Hotels"; "How long does delivery
take?", not "Delivery".

- Start sections at `##`, at least 2 per document; the title is the only `#`.
- Never a bare "Overview", "Other", "Notes" or "Details", and never 2 headings
  with the same words in one document.
- Repeat the subject in the text under it: a section is read on its own.

## How to write a document

1. Copy one from the same section and rename it to its slug.
2. Fill in the 4 fields. Set `updated` to today.
3. Write short sections, lists for steps and rules, numbers in **bold**
   (limits, deadlines, amounts). Keep numbers the same as the policy they
   come from.
4. Link to a policy by its address, like `[expenses policy](/policies/expenses)`;
   other documents have no page, so name them in words. Say which team to file
   a request for (`**Operations**`, `**Finance**` or `**Support**` team).
5. Run `npm test`: it reads every file here and checks these rules.
