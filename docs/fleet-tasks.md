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

## F55: Run the research agent as a LangGraph graph with checkpoints

### Goal

The same research agent as an explicit graph, so the loop can be drawn and a killed run continues where it stopped.
When done, `src/lib/frameworks/langgraph.ts` exports `researchGraph({ model, tools, checkpointer })` and
`runLangGraph({ topic, model, threadId, checkpointer, notebook })`. The graph is a `StateGraph` from
`@langchain/langgraph`. Its state is an `Annotation.Root` with reducers: messages and findings append, and usage adds.
It has 4 nodes:

- **plan** runs once;
- **research** calls the model with `generateText` from `ai`, with the 4 tools of `researchTools` declared without
  `execute`, as `declare` in `src/lib/agent.ts` does;
- **tools** runs the calls the model made, against its own notebook, and returns what they saved as state;
- **write** has only `write_report`, with `toolChoice` set to it.

A conditional edge goes from research to tools while the model calls a tool, and to write when it stops. The graph
compiles with the checkpointer it is given. `checkpointerFor(databaseUrl)` returns `PostgresSaver` from
`@langchain/langgraph-checkpoint-postgres` for a `postgres://` URL, and `MemorySaver` otherwise. Part of WB-100:
Rebuild the research agent as a LangGraph graph.

### Acceptance criteria

- [ ] `src/lib/frameworks/__tests__/langgraph.test.ts`: "resumes a killed run without redoing its findings". With
      `mockAgentModel` and a `MemorySaver`, the second research call throws. `graph.getState({ configurable: { thread_id } })`
      then holds the finding saved before it, and `invoke(null, config)` finishes with a report and that finding once.
- [ ] `src/lib/frameworks/__tests__/langgraph.test.ts`: "goes from research to the tools and back, then to write"
      checks the node order of a scripted run (plan, research, tools, research, write).
- [ ] `src/lib/frameworks/__tests__/langgraph.test.ts`: "picks the checkpointer from the database URL" expects
      `MemorySaver` for `""` and `"pglite://.data/pg"`, and `PostgresSaver` for `"postgres://localhost/x"`. The test
      doesn't connect.
- [ ] `runLangGraph` returns a `ResearchResult` from `toResult` (`src/lib/frameworks/researcher.ts`), with
      `framework: "langgraph"`.

### Constraints

Change only the files below. Use `RESEARCH_INSTRUCTIONS`, `MAX_STEPS`, `toResult` and `researchTools` as they are. No
network, no real model and no database in the tests. Don't import `config` or `env`: the caller passes the model, the
URL and the checkpointer.

### Related code and docs

- changes: `src/lib/frameworks/langgraph.ts`
- changes: `src/lib/frameworks/__tests__/langgraph.test.ts`
- reads: `src/lib/frameworks/tools.ts`
- reads: `src/lib/frameworks/researcher.ts`
- reads: `src/lib/agent.ts`
- reads: `src/test/mock-model.ts`
- reads: `node_modules/@langchain/langgraph/dist/index.d.ts`

### Test

Write first, in `src/lib/frameworks/__tests__/langgraph.test.ts`: "resumes a killed run without redoing its findings",
as in the first criterion. It fails today because `src/lib/frameworks/langgraph.ts` doesn't exist.

## F56: Run the research agent on the Claude Agent SDK, counting tool calls

### Goal

The same agent on the loop Claude Code runs on. When done, `src/lib/frameworks/claude.ts` exports these:

- `claudeResearchOptions({ notebook, counter, model })` builds the options for `query()` from
  `@anthropic-ai/claude-agent-sdk`:
  - the 4 tools of `researchTools` as an in-process MCP server (`createSdkMcpServer`, each tool through `sdkToolFrom`
    in `src/lib/explainer.ts`);
  - `systemPrompt: RESEARCH_INSTRUCTIONS`, `tools: []` (no built-in tool), `allowedTools` naming the server's 4 tools;
  - `permissionMode: "bypassPermissions"`, `maxTurns: 20`;
  - a `PreToolUse` hook that logs each call to stderr and adds it to `counter`.
- `runClaude({ topic, model })` calls `query()` with those options and returns `toResult` from the result message's
  usage and cost.

Part of WB-101: Rebuild the research agent on the Claude Agent SDK.

### Acceptance criteria

- [ ] `src/lib/frameworks/__tests__/claude.test.ts`: "offers only the 4 research tools, with no permission prompts"
      checks `tools`, `allowedTools`, `permissionMode`, `maxTurns` and `systemPrompt` in the options.
- [ ] `src/lib/frameworks/__tests__/claude.test.ts`: "counts every tool call in the PreToolUse hook" calls the hook 3
      times with `hook_event_name: "PreToolUse"` and expects `counter.calls` to be 3. A `PostToolUse` input doesn't
      count.
- [ ] `src/lib/frameworks/__tests__/claude.test.ts`: "builds its result from the result message" maps a fake
      `{ type: "result", usage, total_cost_usd }` message to a `ResearchResult` with `framework: "claude"`.

### Constraints

Change only the files below. Don't change `src/lib/explainer.ts`. Only import from it. The tests never call `query()`:
it starts Claude Code. Keep `runClaude` thin, so the tested parts hold the logic.

### Related code and docs

- changes: `src/lib/frameworks/claude.ts`
- changes: `src/lib/frameworks/__tests__/claude.test.ts`
- reads: `src/lib/explainer.ts`
- reads: `src/lib/frameworks/tools.ts`
- reads: `src/lib/frameworks/researcher.ts`
- reads: `node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts`

### Test

Write first, in `src/lib/frameworks/__tests__/claude.test.ts`: "counts every tool call in the PreToolUse hook", as
above. It fails today because `src/lib/frameworks/claude.ts` doesn't exist.

## F57: Run the research agent on the OpenAI Agents SDK, with a remit guardrail

### Goal

The same agent as 2 agents with a guardrail. When done, `src/lib/frameworks/openai.ts` exports `REMIT`, a list of 20
subjects the research desk covers (order, shipping, refund, invoice, vendor, return, warranty, payment, account,
expense, travel, time off, equipment, laptop, VPN, password, security, purchasing, policy, support). It also exports
`remitGuardrail`, an input guardrail that trips when the topic names none of them, and `researchAgents(model)`:

- a **Researcher** `Agent` with web_search, read_url and save_finding, which hands off to a **Writer** with
  write_report;
- the model is an AI SDK model through `aisdk` from `@openai/agents-extensions/ai-sdk`;
- the guardrail runs before the model (`runInParallel: false`).

`runOpenAI({ topic, model })` calls `run()` with `maxTurns: 20` and returns `toResult` with `framework: "openai"`.
Tracing is off (`setTracingDisabled(true)`), so nothing goes to OpenAI. Part of WB-102: Rebuild the research agent on
the OpenAI Agents SDK.

### Acceptance criteria

- [ ] `src/lib/frameworks/__tests__/openai.test.ts`: "refuses a topic outside the remit with no model call". With a
      `mockAgentModel`, "What is the capital of France?" rejects with `InputGuardrailTripwireTriggered`, and the
      model's `doGenerateCalls` is empty.
- [ ] `src/lib/frameworks/__tests__/openai.test.ts`: "lets a topic in the remit through" expects the guardrail not to
      trip for "How do refunds work for a damaged order?".
- [ ] `src/lib/frameworks/__tests__/openai.test.ts`: "hands off from the Researcher to the Writer" checks that the
      Researcher's `handoffs` hold the Writer, and that only the Writer has write_report.
- [ ] `REMIT` has 20 subjects.

### Constraints

Change only the files below. The remit match is plain code: whole words, case ignored, and no model call. Tracing
stays off. No network in the tests.

### Related code and docs

- changes: `src/lib/frameworks/openai.ts`
- changes: `src/lib/frameworks/__tests__/openai.test.ts`
- reads: `src/lib/frameworks/tools.ts`
- reads: `src/lib/frameworks/researcher.ts`
- reads: `src/test/mock-model.ts`
- reads: `node_modules/@openai/agents-extensions/dist/ai-sdk/index.d.ts`

### Test

Write first, in `src/lib/frameworks/__tests__/openai.test.ts`: "refuses a topic outside the remit with no model
call", as above. It fails today because `src/lib/frameworks/openai.ts` doesn't exist.
