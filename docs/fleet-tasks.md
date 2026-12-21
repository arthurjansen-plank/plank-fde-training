# Fleet tasks

The open batch: small tasks for the agent fleet, written with `/brief` or `/linear-fleet` (one Linear ticket split into
tasks). `node scripts/fleet.mjs file docs/fleet-tasks.md` files each one as a GitHub issue labeled `fleet`. Numbers go
on from the batches in `docs/fleet/`, so a new task never shares a title with a filed one; a finished batch moves there.

## F51: Build the 4 research tools once, on a notebook

### Goal

The framework comparison needs one tool set every framework wraps: `web_search`, `read_url`, `save_finding` and
`write_report`, built with `tool()` from `src/lib/tool.ts`. Today they exist only inside the Day 11 analyst
(`saveFindingTool` in `src/lib/investigate.ts`, `readUrlTool` and `webSearchTool` in `src/lib/tools.ts`), tied to its
loop. When done, `src/lib/frameworks/tools.ts` exports `newNotebook()` (`{ findings: { text, source }[], report: string
| null }`) and `researchTools(notebook, options)`, which returns the 4 tools. Without a Brave key, `web_search` searches
the knowledge base with `find` from `src/lib/knowledge.ts` and gives each hit's address as `knowledge://<section>/<slug>`;
`read_url` reads such an address with `getDocument`, and any other address as `readUrlTool` does. Part of WB-99: Share
one tool set and 5 topics for the framework comparison.

### Acceptance criteria

- [ ] With no `braveSearchKey`, `web_search` for "refund" returns at least one `knowledge://policies/refunds` address.
- [ ] `read_url` on that address returns the document's title and text; an unknown `knowledge://` address returns a
      plain "No such document" text instead of throwing.
- [ ] `save_finding` appends `{ text, source }` to `notebook.findings`, and `write_report` sets `notebook.report`.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Don't change `src/lib/tools.ts` or `src/lib/investigate.ts`: reuse their tools by
importing them. `options` is `{ braveSearchKey?: string; embedder?: Embedder | null; fetch?: typeof fetch }`; with a
key, `web_search` is `webSearchTool`. Each result stays short: at most 5 hits from `find`, each with its title and
heading. No network and no model call in the test.

### Related code and docs

- changes: `src/lib/frameworks/tools.ts`
- changes: `src/lib/frameworks/__tests__/tools.test.ts`
- reads: `src/lib/tool.ts`
- reads: `src/lib/tools.ts`
- reads: `src/lib/investigate.ts`
- reads: `src/lib/knowledge.ts`

### Test

Write first, in `src/lib/frameworks/__tests__/tools.test.ts`: "searches the knowledge base without a key, and reads
what it finds" runs `web_search` with `{ query: "refund" }`, takes the first `knowledge://` address from the text, runs
`read_url` on it and expects the refunds policy's title; then `save_finding` and `write_report` fill the notebook. It
fails today because `src/lib/frameworks/tools.ts` doesn't exist.

## F52: Give the 3 frameworks one prompt and one result shape

### Goal

Each framework's run must return the same numbers so they can be compared. When done, `src/lib/frameworks/researcher.ts`
exports `RESEARCH_INSTRUCTIONS` (the system prompt: research the topic with the 4 tools, save each fact with its
source, end with `write_report`), `MAX_STEPS` (20), the `ResearchResult` type (`framework`, `topic`, `report`,
`findings`, `toolCalls`, `usage` with input and output tokens, `dollars`, `ms`) and `toResult(...)`, which prices the
usage with `costOf` from `src/lib/providers.ts`. Part of WB-99: Share one tool set and 5 topics for the framework
comparison.

### Acceptance criteria

- [ ] `toResult` with 1,000,000 input and 1,000,000 output tokens on `claude-haiku-5-5` gives the dollars `costOf`
      gives for that usage, and `ms` is the end time minus the start time.
- [ ] A model with no price gives `dollars: 0`, not `NaN` or `undefined`.
- [ ] `RESEARCH_INSTRUCTIONS` names each of the 4 tools.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Define the finding type here as `{ text: string; source: string }`; don't import from
`src/lib/frameworks/tools.ts` (another task writes it). No model call.

### Related code and docs

- changes: `src/lib/frameworks/researcher.ts`
- changes: `src/lib/frameworks/__tests__/researcher.test.ts`
- reads: `src/lib/providers.ts`
- reads: `src/lib/investigate.ts`

### Test

Write first, in `src/lib/frameworks/__tests__/researcher.test.ts`: "prices a run with the shared price list" expects
`toResult` to give `costOf`'s dollars and the elapsed milliseconds. It fails today because
`src/lib/frameworks/researcher.ts` doesn't exist.

## F53: Write the 5 topics the knowledge base answers

### Goal

All 3 frameworks run on the same 5 questions, so the numbers compare like with like. When done,
`content/eval/topics.json` holds 5 topics, each `{ "id", "question", "source" }`, where `source` is the knowledge base
document that answers it (such as `policies/refunds`). `src/lib/frameworks/topics.ts` exports `loadTopics()`, which
reads and parses the file with Zod. Part of WB-99: Share one tool set and 5 topics for the framework comparison.

### Acceptance criteria

- [ ] `loadTopics()` returns 5 topics with unique ids, and one of them has the id `refunds`.
- [ ] Each topic's `source` is a document `getDocument` finds, and `find(question, undefined)` ranks a chunk of that
      document among its first 5 hits.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Take the questions from what the documents in `content/knowledge/` say (refunds,
shipping, time off, expenses, IT access…), one section at least twice. No customer data and no network.

### Related code and docs

- changes: `content/eval/topics.json`
- changes: `src/lib/frameworks/topics.ts`
- changes: `src/lib/frameworks/__tests__/topics.test.ts`
- reads: `src/lib/knowledge.ts`
- reads: `content/eval/golden.json`

### Test

Write first, in `src/lib/frameworks/__tests__/topics.test.ts`: "has 5 topics the knowledge base answers" loads the
topics and, for each one, expects its `source` among the paths of `find(question, undefined)`'s first 5 hits. It fails
today because `content/eval/topics.json` doesn't exist.

## F54: Refuse more than one statement in the database MCP query tool

### Goal

`readOnlyQuery` in `mcp/database.ts` runs the query tool's SQL with `connection.unsafe(text, params)`. With no params,
postgres.js uses the simple protocol (`node_modules/postgres/src/index.js`, `unsafe`), which runs several statements,
so `SELECT 1) a; COMMIT; BEGIN READ WRITE; DELETE FROM requests; COMMIT; SELECT * FROM (SELECT 1` could leave the
read-only transaction. When done, the statement runs with `{ simple: false }` (the extended protocol, one statement
only). The function moves to `src/mcp/database.ts` as `readOnlyQuery(sql)`, so a test can reach it, and
`mcp/database.ts` uses it. Part of WB-104: Refuse more than one statement in the database MCP query tool.

### Acceptance criteria

- [ ] With a fake `sql` whose `reserve()` records each `unsafe` call, `readOnlyQuery(sql)("SELECT 1")` runs
      `BEGIN READ ONLY`, then the statement with `{ simple: false }`, then `ROLLBACK`, and releases the connection.
- [ ] When the statement throws, `ROLLBACK` still runs, the connection is released, and the error reaches the caller.
- [ ] Through the MCP client of `src/mcp/__tests__/database.test.ts`, the query tool given the payload above answers
      an error, and `SELECT count(*) FROM requests` is the same before and after.
- [ ] `npm run check` passes.

### Constraints

Change only the files below. Keep both guards: the subquery (`asSubquery`) and the rolled-back `READ ONLY`
transaction. Keep `mcp/database.ts` writing only to stderr. In `AGENTS.md`, change only the line that names where the
guards live.

### Related code and docs

- changes: `src/mcp/database.ts`
- changes: `src/mcp/__tests__/database.test.ts`
- changes: `mcp/database.ts`
- changes: `AGENTS.md`
- reads: `node_modules/postgres/src/index.js`

### Test

Write first, in `src/mcp/__tests__/database.test.ts`: "runs the statement alone, in a rolled-back read-only
transaction" calls `readOnlyQuery` with a fake `sql` and expects the 3 `unsafe` calls in order, the middle one with
`{ simple: false }`. It fails today because `readOnlyQuery` lives in `mcp/database.ts`, which can't be imported (it
connects and exits at load).
