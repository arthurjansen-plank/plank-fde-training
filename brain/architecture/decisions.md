# Decisions

Every decision that shaped WorkBot, numbered. Cite one by its number ("per D7"). A reversed decision is
marked **Superseded** in place, with the date and the decision that replaced it, and is never deleted or
archived.

## D1: One Postgres behind one module

- **Decided:** One Postgres, reached only through `src/lib/db.ts`; PGlite when there is no server. (Day 5, 2026-12-08)
- **Why:** The same SQL runs in tests, on a laptop and on Neon, so tests cover the real queries.
- **Costs:** One database for everything: work, search, memory, traces.
- **To reverse:** Swap the driver in `db.ts`; nothing else talks to the database.

## D2: A read-only database MCP server

- **Decided:** The database MCP server only reads, with 2 guards: a subquery and a rolled-back `READ ONLY` transaction. (Day 5, 2026-12-08)
- **Why:** An agent exploring data must never change it.
- **Costs:** Agents can't fix data through it; a person writes.
- **To reverse:** Remove one guard knowingly, in `src/mcp/database.ts` or `mcp/database.ts`.

## D3: Providers behind one interface, priced in code

- **Decided:** Model providers behind one interface, with each model's price in code (`providers.ts`). (Day 6, 2026-12-08)
- **Why:** Changing provider or model is a setting, and every call can be priced.
- **Costs:** Prices are kept by hand when a provider changes them.
- **To reverse:** Delete the price list; costs and the dollar limits stop working.

## D4: An anonymous visitor, no accounts

- **Decided:** An anonymous `visitor` cookie instead of accounts; conversations kept in the browser. (Days 5 and 8, 2026-12-08 and 2026-12-10)
- **Why:** Shipped without sign-in, and less personal data on the server.
- **Costs:** No permissions: the admin pages are open; conversations don't follow a person to another device.
- **To reverse:** Add sign-in, then key memories, traces and admin on the user, not the cookie.

## D5: Generated pages from a fixed catalog

- **Decided:** Generated pages use only a fixed catalog of components, and only the live data. (Day 9, 2026-12-10)
- **Why:** A model can't draw what we can't render, or invent a figure.
- **Costs:** Each new kind of block is code and a catalog entry.
- **To reverse:** Loosen the catalog in `src/lib/catalog.ts`.

## D6: Memory as facts that never fail a reply

- **Decided:** Memory is short facts per visitor in Postgres, read before a reply and learned after it, and never fails a reply. (Day 10, 2026-12-10)
- **Why:** The chat remembers people without slowing or breaking an answer.
- **Costs:** A fact can be wrong until the person forgets it on `/settings`.
- **To reverse:** Drop the `memories` table and the note in `/api/chat`.

## D7: Our own agent loop

- **Decided:** Our own agent loop (`agent.ts`) instead of a framework. (Day 11, 2026-12-11)
- **Why:** Limits in steps, dollars and seconds, and a failed tool that never crashes a run.
- **Costs:** We maintain the loop.
- **To reverse:** Move the analyst to a framework with the same limits.

## D8: Fixed steps are a function, not an agent

- **Decided:** A workflow with fixed steps is a function, not an agent (`intake`); the customer-reply pipeline runs on the Claude Agent SDK. (Day 12, 2026-12-14)
- **Why:** Autonomy only where a task needs it; hooks check each handoff in the pipeline.
- **Costs:** Two ways to build multi-step work.
- **To reverse:** Turn `intake` into an agent if its steps stop being fixed.

## D9: Search in the same Postgres

- **Decided:** Knowledge search in the same Postgres, with pgvector; by words when there are no vectors or the embedder fails. (Day 13, 2026-12-14)
- **Why:** 52 documents are small, and search keeps working without Voyage AI.
- **Costs:** Moving the index if the documents become millions.
- **To reverse:** Point `find` in `knowledge.ts` at a vector database.

## D10: Every outside URL through web.ts

- **Decided:** Every URL a model or a user chose goes through `web.ts`: public addresses only, each redirect checked, 512 KB at most; the browser agent too. (Days 7 and 14, from 2026-12-09)
- **Why:** No agent can be steered into the private network.
- **Costs:** Some pages can't be read.
- **To reverse:** Widen the guards in `web.ts`; never bypass the module.

## D11: Documents as typed records, checked by a person when doubtful

- **Decided:** A document becomes a typed record by filling a Zod schema, with a confidence per field; under 0.7 a person checks it. (Day 17, 2026-12-16)
- **Why:** Wrong fields are caught where they enter, and only the doubtful ones cost a person time.
- **Costs:** A person reviews some documents that were right.
- **To reverse:** Change the threshold in `extract.ts`.

## D12: Durable workflows on Inngest

- **Decided:** Durable workflows on Inngest, every write safe to repeat (ids and message keys). (Day 18, 2026-12-16)
- **Why:** A 3-day wait survives a deploy or a crash, and a retry never files twice.
- **Costs:** One more outside service, and its keys.
- **To reverse:** Rewrite `src/inngest/` on a queue of our own.

## D13: Traces without text, prompts with versions

- **Decided:** Traces keep cost and time, never text; prompts have versions in the database and are scored before they get traffic. (Day 19, 2026-12-17)
- **Why:** We see cost and failures without storing what people wrote; a bad prompt rolls back without a deploy.
- **Costs:** A bad reply can't be read afterwards.
- **To reverse:** Add transcripts, with a retention rule; or drop the `prompts` table.

## D14: No model key in production, no fallback model

- **Decided:** Production has no model key, by the owner's choice; and no fallback model. (Day 19, 2026-12-17)
- **Why:** No spend or exposure while WorkBot is a course project.
- **Costs:** The AI features fail on Vercel; testing them is local.
- **To reverse:** Set `ANTHROPIC_API_KEY` on Vercel; add a fallback chain (missing list in `docs/architecture.md`).

## D15: The small model by default

**Superseded in part** (2026-12-22) by D18: triage moved to the large model on measurements; the rest stands.

- **Decided:** The small model (Haiku) by default, a larger one only where writing or judging needs it. (Day 20, 2026-12-17)
- **Why:** It costs a twentieth and passes our evals.
- **Costs:** Weaker writing.
- **To reverse:** Set `ROUTES`, or change `routes` in `src/lib/routing.ts` and `MODEL_SIZES` in `providers.ts`.

## D16: One policy for 3 agents

- **Decided:** One policy for 3 agents: `AGENTS.md` is the source, each folder's `CLAUDE.md` imports that folder's `AGENTS.md`, and `.claude/`, `.codex/` and `opencode.jsonc` hold the same servers, skills and permissions. (Day 21, 2026-12-18)
- **Why:** Every agent works from the same rules; Codex reads at most 32 KB, so module notes live in `src/AGENTS.md`.
- **Costs:** 3 config files to keep in step (`scripts/__tests__/agent-config.test.ts` fails when they drift).
- **To reverse:** Keep only the agent the team uses and delete the others' files.

## D17: LangGraph.js for a new agent loop

- **Decided:** A new agent that needs a loop of its own is built on LangGraph.js; the customer-reply pipeline stays on
  the Claude Agent SDK and the analyst keeps its own loop. (Day 23, 2026-12-21)
- **Why:** It sent the fewest tokens of the 3 frameworks on the same 5 topics (about 9,000 a run, against 13,500 and
  19,000), and its Postgres checkpointer lets a killed run continue from its last saved step (`docs/frameworks.md`).
- **Costs:** The most code (the graph, its state and the tool loop by hand) and 2 more packages.
- **To reverse:** Rebuild the agent on `query()` from the Claude Agent SDK, as `src/lib/frameworks/claude.ts` does.

## D18: One routing table, chosen by task from measurements

**Superseded in part** (2026-12-22) by D19: the judge is fixed on the large model, with no fallback; the rest stands.

- **Decided:** Every model call names one of 8 tasks, and one table (`routes` in `src/lib/routing.ts`) gives each task
  its routes in order, the later ones as fallbacks. The chat and extraction start on Haiku, triage on Sonnet. (Day 24,
  2026-12-22)
- **Why:** `npm run routes` measured each task on both sizes: Haiku matched Sonnet on the chat (0.98 against 1.00) and
  extraction (0.97 both) at a seventeenth of the cost, but scored 0.77 against 0.94 on triage, where a mistake sends a
  request to the wrong team (`docs/routing.md`).
- **Costs:** Triage costs $0.0028 a message instead of $0.0001. Without an OpenAI key, every fallback stays with
  Anthropic, so a provider-wide outage still reaches the person.
- **To reverse:** Change a task's routes in `src/lib/routing.ts`, or set `ROUTES` (`triage=anthropic/small`).

## D19: Evals as the development loop

- **Decided:** The judge is fixed on Sonnet (`routes.judge` is `["anthropic/large"]`), a model the chat doesn't run on,
  with no fallback. D18's judge row (small, then large) is superseded. (Day 25, 2026-12-22)
- **Why:** A model shouldn't grade its own replies, and Haiku was grading Haiku's chat. With no fallback, a judge can't
  change model in the middle of a run and change the scores without saying so: the run fails instead (`docs/routing.md`).
- **Costs:** Each judged case costs more, and a Sonnet outage stops the evals instead of falling back to Haiku. In `npm run routes`, Sonnet grades its own
  replies on the chat's large row, which may lift that row's score against Haiku's.
- **To reverse:** Set `ROUTES` (`judge=anthropic/small`), or change the judge's routes in `src/lib/routing.ts`.

## D20: One research agent, and the customer as configuration

- **Decided:** `investigate` is one agent on Haiku with every research tool (the knowledge tools, `read_url`,
  `browse_site`, `web_search`, `save_finding`, `write_report`), not an analyst on Sonnet delegating to 2 specialists;
  the routing table's `research` row puts `anthropic/small` first. The customer (name, assistant, teams, filing,
  readable sections) is `content/customer.json`, parsed by `src/lib/customer.ts`. (Day 26, 2026-12-24)
- **Why:** The Day 26 audit (`docs/architecture.md`) found these the 2 costliest departures from the principles
  (`principles.md`). On the 13 golden answer cases at `e15ccc3`, the delegation scored 1.00 at $0.0302 and 46 s a
  question, one agent on Haiku 0.98 at $0.0023 and 20 s; the gap is under the detectable change (0.04), and the rule,
  written before the run, says a gap under it is no reason to keep the costlier design. A new customer touched 13
  files; now 1, and the smoke eval stayed within the noise (triage 0.88 on 4 cases, where a change under 0.30 is noise).
- **Kept, and its cost:** The reply pipeline (`explainer.ts`) keeps its 3 subagents: it runs only in the terminal and
  was not measured. The request page's run reads only `customerSections`: with the web tools in the same context, a
  prompt injection could send internal text out in a URL, so the page's reports can't cite `people/`, `it/` or
  `manuals/`. Paired by question, Haiku alone scored lower on 3 of 13 and never higher; 13 cases can't tell that
  from noise, and web search was off in the run.
- **To reverse:** Set `ROUTES=research=anthropic/large` for the large model at once. For the delegation, restore
  `investigate.ts` and its tests from before #357 (`git show bb4b45c^:src/lib/investigate.ts`) and the comparison
  from #352 to measure again. The customer goes back to code only by undoing #353; a second customer is a second file.

## D21: The vendor's own MCP server, and the sync built here

- **Decided:** WorkBot reaches the ticketing system (GitHub issues) through GitHub's own MCP server with one
  fine-grained token (`GITHUB_TOKEN`, `GITHUB_REPO`), keeps a copy in Postgres pulled every 15 minutes
  (`tickets.ts`, `sync-tickets.ts`), and gives the model 3 tools of its own (`find_ticket`, `file_ticket`,
  `comment_on_ticket`), each write once per key (`filings.ts`). A platform (Composio, Nango) is for the long tail.
  (Day 27, 2026-12-28)
- **Why:** The vendor's server needed only a token and answered in about 2 s (`docs/integrations.md`, measured); of
  what a platform adds beyond the sign-in, WorkBot needed only the sync, and that was 287 lines here. Our 3 tools
  keep the names, inputs and descriptions ours, and a copy keeps search working when the token or GitHub fails.
- **Kept, and its cost:** One token files as its owner, so GitHub can't tell who asked; per-person sign-in waits for
  accounts (D4). We own the sync's code and its first backfill. A change to GitHub's tool schemas breaks our adapter
  (the live test shows it). Composio and Nango were judged from their documentation, not run.
- **To reverse:** Unset `GITHUB_TOKEN` or `GITHUB_REPO` and the ticket tools, the sync and the page's table turn off.
  To remove it, revert the Day 27 PRs (#362 to #377) and drop the `tickets`, `syncs` and `filings` tables.

## D22: One shape per record, 3 paths to keep it fresh, and rules before the model

- **Decided:** Every source maps onto `Ticket` or `Contact` (`src/lib/unified.ts`) with its record kept whole in
  `raw`; the ticket copy is kept fresh by a 15-minute pull, GitHub's webhook and a nightly reconciliation, each logging
  how far behind it left the copy (`ticket_events`, shown on `/admin/tickets`); what has a right answer (a phone's
  format, a company from a domain, a team from a title's words, an invoice over a threshold) is an ordered rule in
  `content/rules.json` that runs before the model sees the record. Public pages are cached an hour per tenant and say
  their age. (Day 28, 2026-12-29)
- **Why:** One shape means the tools, rules and dashboard are written once for every source. A pull alone leaves the
  copy up to 15 minutes behind; a webhook alone misses what isn't delivered; reconciliation finds both, and the logged
  lag replaces a guess (`docs/data-layer.md`, measured). A rule is free, instant and testable where a model is none of
  these.
- **Kept, and its cost:** 3 paths are 3 pieces of code to keep working. The webhook needs a public address and a
  shared secret. Rules are a table someone must keep true; only the team's rule is stored with the record. A
  document's sender can only fill a contact's blanks, so a real change of phone needs a person.
- **To reverse:** Remove the webhook route and the nightly trigger to go back to the pull alone; empty
  `content/rules.json` to stop the rules. To remove it all, revert the Day 28 PRs (#386 to #412) and drop the
  `contacts` and `ticket_events` tables and the 4 columns added to `tickets`.

## D23: Configuration in levels, rules in a language, records from descriptions

- **Decided:** What changes from customer to customer is configuration read in one order: the product's defaults
  (`content/defaults.json`), the customer's file (`content/customers/<id>.json`, chosen by `CUSTOMER`), then `ROUTES`,
  resolved once by `resolve` in `src/lib/settings.ts`. The Day 28 rule table is a small language with a BNF grammar and
  an Ohm parser (`src/lib/rule-language.ts`): the product's rules in `content/rules.rules`, a customer's routing rules in
  its `<id>.rules`. The model may propose a rule; the parser and a dry run check it, and only a person's `--approve`
  adds it. A kind of record (`vendor`, `location`) is a JSON description that `npm run generate` turns into its table,
  module, route, page and test, and `npm run check` fails when a generated file differs. The check runs as a Turborepo
  task graph with a cache. One deployable still; no `apps/` and `packages/` split. (Day 29, 2026-12-30)
- **Why:** Harbor Dental came up from 2 files and no code. A rule line reads in a diff, a model can write it, and one
  parser checks both; JSON rules didn't read well and a model's JSON had no grammar to fail against. 37 lines of
  description became 848 lines of code nobody writes by hand. The task graph restores a warm check in 258 ms on CI,
  against 2m 35s cold (`docs/config.md`). A package with one reader is a layer, not a boundary, so the split waits for
  a second app.
- **Kept, and its cost:** A grammar is code to keep: a new kind of rule is a grammar change, its semantics and its
  printer. The generator (725 lines) is harder to change than the 16 files it writes, and it covers create and list
  only. `CUSTOMER` is one customer per deployment: the database, knowledge base and traces are not split. `SAFETY` in
  the chat's prompt still names Fieldstone's teams. Turborepo is one more tool, and a missing input in `turbo.json`
  would restore a stale result.
- **To reverse:** Set the routes back in `routing.ts` and read `content/customers/fieldstone.json` without `CUSTOMER`;
  turn `.rules` back into JSON with `parseRules` once; delete `content/entities/` and keep the generated files as
  ordinary code; point `npm run check` back at the chained scripts. The Day 29 PRs are #415 to #4xx.
