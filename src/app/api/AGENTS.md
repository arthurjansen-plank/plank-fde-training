# API routes (src/app/api/)

Rules for the endpoints in this folder. They add to the root `AGENTS.md`.
To make a new one, run `/api-route <name> [methods]`: it follows them.

## A route is a folder of 3 files

`src/app/api/<name>/` is `/api/<name>`, and holds:

- `types.ts`: the Zod schemas. One request schema per method that takes input
  (`PostRequest` for a JSON body, `GetRequest` for the query string), one
  response schema per body it answers (`<Name>Response`), and `ErrorResponse`.
  Each schema exports its type under the same name, with `z.infer`.
- `route.ts`: one exported `async function <METHOD>` per HTTP method.
- `__tests__/route.test.ts`: Vitest tests that call the handlers and parse every
  response body with its schema.

`/api/health` is the one exception: it takes no input and has no `types.ts`.

## The schemas are the contract

- `types.ts` is what callers can rely on. Change a schema only on purpose,
  and update the tests and every caller in the same commit.
- Validate all input with `safeParse` before using it. Read a JSON body with
  `await request.json().catch(() => null)`, so broken JSON fails validation
  instead of throwing.
- Type each body you send as its response type before `Response.json`.
- Reuse the schemas in `src/lib` instead of copying them (`PostRequest` is
  `NewRequest` from `src/lib/request-model.ts`).

## Status codes

| Code | When                                                                 |
| ---- | -------------------------------------------------------------------- |
| 200  | Success with a body (GET, PUT, PATCH, DELETE)                        |
| 201  | POST created something; the body holds it                            |
| 400  | Input failed its schema; body is `ErrorResponse` with the Zod issues |
| 404  | The URL names a record that does not exist; body is `ErrorResponse`  |
| 405  | A method the route doesn't export; Next.js answers it, write nothing |
| 500  | An unexpected error; let it throw, don't catch it to answer 200      |

Use one `badRequest(issues)` helper per route for the 400 answer.

## Handlers hold no logic

- A handler parses input, calls a function in `src/lib`, and answers. Rules,
  storage and calculations live in `src/lib` (such as `createRequest` and
  `listRequests` in `src/lib/requests.ts`), where pages and Server Actions
  use them too.
- Read settings from `config` in `@/lib/config`, never `env` or `process`.
- Cache Components prerenders a `GET` that reads no request data. Call
  `await connection()` first, or read through a `src/lib` function that
  awaits `io()`, so it runs on each request. The build must list it as `ƒ`.
- Answer with `Cache-Control: no-store` when the data changes between calls.
- Keep `/api/health` to `checkDatabase()` (`select 1`) and no other call: 200 when
  the database answers, 503 when it doesn't, never the reason why.
