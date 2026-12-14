# Company policies (content/policies/)

Each Markdown file here is one company policy, shown at `/policies` and
`/policies/<slug>`. `src/lib/policies.ts` is the only code that reads them.

## Files

- One policy per file, named `<slug>.md`. The slug is lowercase words joined
  by hyphens (`remote-work.md`), and it becomes the address:
  `/policies/remote-work`. Other names fail the build.
- Every `.md` file in this folder is read as a policy, except `CLAUDE.md`.
- Pages are prerendered, so a new or changed policy shows after a deploy.

## Front matter

Each file starts with YAML between two `---` lines, with exactly these 4
fields. `PolicyFrontMatter` in `src/lib/policies.ts` checks them, and an
unknown field is an error.

| Field     | What it holds                                           | Example                     |
| --------- | ------------------------------------------------------- | --------------------------- |
| `title`   | The policy's name, shown as its heading and in the list | `Travel`                    |
| `summary` | One sentence on what it covers, shown in the list       | `How to book work trips...` |
| `owner`   | The team that keeps it up to date                       | `Operations`                |
| `updated` | The day it last changed, as `YYYY-MM-DD`                | `2026-10-15`                |

## How to write a policy

1. Copy an existing file, such as `travel.md`, and rename it to its slug.
2. Fill in the 4 fields. Set `updated` to today.
3. Write the body in Markdown. Start sections at `##`: the page shows the
   title as the only `#` heading.
4. Write for an employee: short sections, lists for steps and rules, numbers
   in **bold** (limits, deadlines, amounts).
5. Link to other policies by their address, like `[expenses policy](/policies/expenses)`,
   and say which team to file a request for when someone needs to act.
6. Run `npm test`: it reads every file here, so a bad front matter fails it.
