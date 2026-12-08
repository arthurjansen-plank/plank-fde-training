# Day 2: tests and Claude Code tooling

Dec 4 · PRs #13–#24

## What we built

- **Tests** (#13–#17): Vitest with the `@/` alias, tests for `config` and the
  `SiteHeader`, and `npm test` inside `npm run check`, so CI runs them.
- **Skills**, Claude Code commands that follow the project's patterns:
  - `/component <Name>` (#18): a component from shadcn/ui primitives, with a test.
  - `/api-route <name> [methods]` (#19): Zod schemas, handlers that answer 400,
    and tests.
  - `/pre-deploy` (#20): types, tests, no `console.log`, every variable set.
  - `/pr-review [number]` (#22): runs the review agents and merges their findings.
- **Review agents** (#21): `bug-hunter`, `performance-reviewer` and
  `security-reviewer`, one angle each.
- **A hook** (#23): Prettier formats every file Claude Code edits.

## Numbers

- 12 PRs in under 2 hours, each through the loop.
- Tests went from 0 to the first suite run on every PR.

## What we learned

- **A test must be able to fail.** Every skill ends by breaking one value the
  test checks, watching it fail, and restoring it. A test that never fails
  proves nothing.
- **Write the pattern down once.** A skill turns "how we make an API route"
  into steps Claude follows the same way every time, so new code matches old.
- **Reviews work better split by angle.** Three narrow reviewers (bugs,
  speed, security) find more than one broad one, and `/pr-review` merges
  their answers by severity.
- **Let tools fix what humans argue about.** The Prettier hook ends format
  discussions and keeps `format:check` green.
- **Repeated query keys are easy to lose.** `Object.fromEntries` keeps only
  the last `?tag=`; the `/api-route` skill reads every value (#19).

## Open

- Nothing blocking. The skills and agents are used from Day 3 on.
