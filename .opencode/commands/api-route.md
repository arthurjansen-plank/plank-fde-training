---
description: "Create a WorkBot API endpoint in src/app/api/<name>/ with Zod schemas (types.ts), one handler per HTTP method that answers 400 on invalid input (route.ts), and Vitest tests (__tests__/route.test.ts). Use when asked for /api-route <name> [methods] or for a new API endpoint."
---

<!-- Written by scripts/sync-commands.mjs from .claude/skills/api-route/SKILL.md. Edit the skill, then run npm run sync:commands. -->

# /api-route <name> [methods]

Create the endpoint from `$ARGUMENTS`: the first word is `name`, the rest are
the methods.

## 1. Work out the inputs

- `name` is kebab-case, e.g. `workflows` or `team-members`. The URL is
  `/api/<name>`. If it is missing, ask.
- `methods` are `GET`, `POST`, `PUT`, `PATCH` or `DELETE`, written in any case
  and separated by spaces or commas. If none are given, use `GET`.
- If `src/app/api/<name>/` already exists, stop and ask. Never overwrite.
- If what each method takes or returns is unclear, ask in one short question.

Read `src/app/api/health/route.ts` first: new routes follow its style.

## 2. types.ts: the schemas

Zod (`import { z } from "zod"`) checks data at runtime and gives its
TypeScript type, so one schema is both the check and the type.

- One request schema per method that takes input: `<Method>Request`, e.g.
  `GetRequest` for the query string, `PostRequest` for the JSON body.
- One response schema: `<Name>Response`, e.g. `WorkflowsResponse`.
- Export each type next to its schema with `z.infer`, under the same name:
  `export type WorkflowsResponse = z.infer<typeof WorkflowsResponse>;`
- The error body every route uses:
  `export type ErrorResponse = { error: string; issues: z.ZodError["issues"] };`

## 3. route.ts: one function per method

- Export one `async function <METHOD>(request: NextRequest): Promise<Response>`
  per method (`import type { NextRequest } from "next/server"`).
- Read input, then validate it with `safeParse`:
  - `GET` and `DELETE`: the query string, through this helper. Don't use
    `Object.fromEntries(searchParams)`: it keeps only the last value of a
    repeated key, so `?tag=a&tag=b` would lose `a`.

    ```ts
    // Keeps repeated keys: ?tag=a&tag=b becomes { tag: ["a", "b"] }.
    function queryOf(
      searchParams: URLSearchParams,
    ): Record<string, string | string[]> {
      const query: Record<string, string | string[]> = {};
      for (const key of new Set(searchParams.keys())) {
        const values = searchParams.getAll(key);
        query[key] =
          values.length === 1 ? (searchParams.get(key) ?? "") : values;
      }
      return query;
    }
    ```

    A key that may repeat gets a schema that takes one value or many:
    `z.array(z.string()).or(z.string().transform((value) => [value]))`.

  - `POST`, `PUT` and `PATCH`: the body,
    `await request.json().catch(() => null)`, so broken JSON fails validation
    instead of throwing.
- On a failed parse, answer **400** with the issues, through one helper:

  ```ts
  function badRequest(issues: ErrorResponse["issues"]): Response {
    const body: ErrorResponse = { error: "Invalid request", issues };
    return Response.json(body, { status: 400 });
  }
  ```

- On success, build the body typed as `<Name>Response` and return it with
  `Response.json`: status 200, or 201 when `POST` creates something.
- A handler that reads the request already runs on every request. A `GET`
  that reads nothing from the request must call `await connection()` first
  (from `next/server`), or Cache Components prerenders it at build time.
- Settings come from `config` in `@/lib/config`, never from `env` or `process`.
- No `any`: the parsed `data` is already typed.

## 4. **tests**/route.test.ts: the tests

- Write it in `src/app/api/<name>/__tests__/route.test.ts`. Import the handlers
  from `../route` and the schemas from `../types`.
- Call each handler with `new NextRequest("http://localhost/api/<name>...")`
  (`import { NextRequest } from "next/server"`); for a body, pass
  `{ method: "POST", body: JSON.stringify(...) }`.
- **One test per method** with valid input: check the status, then check the
  body with the response schema, e.g. `WorkflowsResponse.parse(await res.json())`.
- **One test with invalid input**: expect status 400 and a non-empty `issues`.
- If a query key may repeat, test it too: `?tag=a&tag=b` must keep both values.

## 5. Check it

1. Run `npm test`. The new tests must pass.
2. Prove a test can fail: break one value the tests check, run `npm test` and
   see it fail, then restore the file exactly.
3. Run `npm run check`. In the build output the route must show as `ƒ`
   (runs per request).
4. Add the route to the **Routes** table in `README.md`, as AGENTS.md asks for
   every main route.

## 6. Hand back

Show the three files. Don't commit: AGENTS.md says commit, push and merge only
with the owner's OK. Then follow the normal PR loop.
