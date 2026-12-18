---
description: "Create a WorkBot React component in src/components/<kebab-name>.tsx, built from the shadcn/ui primitives, with a Vitest test in src/components/__tests__/. Use when asked for /component <Name> or for a new shared component."
---

<!-- Written by scripts/sync-commands.mjs from .claude/skills/component/SKILL.md. Edit the skill, then run npm run sync:commands. -->

# /component <Name>

Create the component `$ARGUMENTS` and its test, matching the project's pattern.

## 1. Work out the names

- `Name` is PascalCase, e.g. `StatusCard`. If `$ARGUMENTS` is empty or not
  PascalCase, ask for the name before going on.
- `kebab-name` is the file name, e.g. `StatusCard` → `status-card`.
- Files: `src/components/<kebab-name>.tsx` and
  `src/components/__tests__/<kebab-name>.test.tsx`.
- If either file already exists, stop and ask. Never overwrite.

## 2. Read the pattern first

Match these two files in style, structure and imports:

- `src/components/site-header.tsx`: the component.
- `src/components/__tests__/site-header.test.tsx`: its test.

If what the component should show is unclear, ask in one short question.

## 3. Write the component

- One named export: `export function <Name>() { ... }`. No default export.
- Build it from the shadcn/ui primitives in `src/components/ui/` (`Button`,
  `buttonVariants`, `Card` and its parts, `Badge`). List that folder first.
  If a primitive you need is missing, add it with
  `npx shadcn@latest add <primitive>`, then `npm run format`.
- Server Component by default. Add `"use client"` only for state, effects or
  browser APIs.
- Style with Tailwind classes. Use `next/link` for links inside the app.
- Read settings from `config` in `@/lib/config`, never from `env` or `process`.
- Import with the `@/` alias. Start with a one-line comment that says what the
  component is and where it appears.
- Take props only if the component needs them, typed with a `type <Name>Props`.

## 4. Write the test

- Render with `renderToStaticMarkup` from `react-dom/server`, then use
  `describe`, `it` and `expect(markup).toContain(...)` from `vitest`.
- One `it` per thing a person would notice if it broke: the visible text and
  each link's `href`.
- Import the component by its path: `@/components/<kebab-name>`.

## 5. No barrel file

Other projects re-export components from an `index.ts`. This project imports
each component by its path and has no barrel files, so don't create or edit
one.

## 6. Check it

1. Run `npm test`. The new tests must pass.
2. Prove the test can fail: break one asserted value in the component, run
   `npm test` and see it fail, then restore the file exactly.
3. Run `npm run check`.

## 7. Hand back

Show the two new files. Don't commit: AGENTS.md says commit, push and merge
only with the owner's OK. Then follow the normal PR loop.
