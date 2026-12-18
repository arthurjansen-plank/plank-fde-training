# How we write code

The linters and `AGENTS.md` hold the hard rules. These are the habits behind them.

- **The fewest concepts that meet the criteria.** No scaffolding for a future ticket; inline what is used once.
- **Types that refuse bad states:** a Zod schema at every boundary (body, form, model output, row, file) and
  discriminated unions over loose flags, so a bad value fails where it enters.
- **Fail loudly at the edge, never in the middle of a reply:** refuse malformed input with the reason; a
  side job (memory, traces, summary) that fails costs only itself.
- **Every write safe to repeat:** an id or a key, so a retry never files or sends twice.
- **Guarantees in code, not in a prompt:** limits, approvals, who may read what.
- **One owner per outside thing:** `env.ts` for variables, `db.ts` for the database, `web.ts` for URLs.
- **Comments say why**, in full sentences, above the code they explain.
- **A test beside the code** (`__tests__/`), with the network and the model faked; a test that can fail.
- **A live test** (`*.live.test.ts`) only for what needs the real API, and its cost stays under a cent.
