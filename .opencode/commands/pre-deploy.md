---
description: "Check WorkBot is ready to deploy - type check, tests, no console.log in src/, every variable in .env.example set - and answer with a pass/fail table and a verdict. Use for /pre-deploy or before a deploy."
---

<!-- Written by scripts/sync-commands.mjs from .claude/skills/pre-deploy/SKILL.md. Edit the skill, then run npm run sync:commands. -->

# /pre-deploy

Claude Code ran these four checks before you read this. Each one ends with a
`RESULT:` line. A failing check must not abort the skill, so each command
prints its result instead of exiting with an error.

## 1. Type check

!`npm run typecheck -s 2>&1 && echo "RESULT: pass" || echo "RESULT: fail"`

## 2. Tests

!`npm test -s 2>&1 && echo "RESULT: pass" || echo "RESULT: fail"`

## 3. console.log under src/

!`grep -rn "console\.log" src/ && echo "RESULT: fail" || echo "RESULT: pass (none found)"`

## 4. Environment variables

Loads `.env.local`, then `.env` (the first file wins, as in Next.js), and
checks every name in `.env.example`. A variable whose line above starts with
`# optional` may be empty; when it is set, it counts like any other.

!`node -e 'for (const f of [".env.local", ".env"]) { try { process.loadEnvFile(f); } catch {} } const lines = require("fs").readFileSync(".env.example", "utf8").split("\n"); const vars = lines.map((l, i) => ({ name: l.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/)?.[1], optional: /^#\s*optional/i.test(lines[i - 1] ?? "") })).filter((v) => v.name); const missing = vars.filter((v) => !v.optional && !process.env[v.name]).map((v) => v.name); const skipped = vars.filter((v) => v.optional && !process.env[v.name]).map((v) => v.name); const set = vars.length - missing.length - skipped.length; console.log((missing.length ? "Missing: " + missing.join(", ") : "All required variables set") + "\nSet: " + set + " of " + vars.length + (skipped.length ? "\nOptional, empty (skipped): " + skipped.join(", ") : "") + "\nRESULT: " + (missing.length ? "fail" : "pass"));'`

## Your answer

Reply with this table and one verdict line, and nothing else: no
introduction, no advice, no fixes.

| Check                 | Result  | Detail                                                           |
| --------------------- | ------- | ---------------------------------------------------------------- |
| Type check            | ✅ / ❌ | errors count, or "clean"                                         |
| Tests                 | ✅ / ❌ | passed / total, or the failing test names                        |
| console.log in src/   | ✅ / ❌ | `file:line` of each one, or "none"                               |
| Environment variables | ✅ / ❌ | missing names, or "all required set", plus skipped optional ones |

**Verdict: ready to deploy** if all four pass, otherwise **Verdict: not ready**
followed by the failing checks' names.
