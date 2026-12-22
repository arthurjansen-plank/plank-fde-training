# Day 23: Agent frameworks compared

> **Dec 21–22** · PRs [#283](https://github.com/arthurjansen-plank/plank-fde-training/pull/283)–[#297](https://github.com/arthurjansen-plank/plank-fde-training/pull/297) · Linear WB-99 to WB-104
>
> Day 11's research agent was rebuilt on LangGraph.js, the Claude Agent SDK and the OpenAI Agents SDK, over one set of
> tools. The fleet from Day 22 built it: `/linear-fleet` split the Linear tickets into 8 briefs in 3 waves, and agents
> wrote and merged them. A real run on 5 topics picked LangGraph.js for new agents (D17).

**Contents**

1. [What we built](#1-what-we-built)
2. [From Linear tickets to fleet tasks](#2-from-linear-tickets-to-fleet-tasks)
3. [The shared tools (WB-99)](#3-the-shared-tools-wb-99)
4. [The 3 frameworks (WB-100 to WB-102)](#4-the-3-frameworks-wb-100-to-wb-102)
5. [The comparison (WB-103)](#5-the-comparison-wb-103)
6. [The database MCP fix (WB-104)](#6-the-database-mcp-fix-wb-104)
7. [Numbers](#7-numbers)
8. [What we learned](#8-what-we-learned)
9. [Open](#9-open)

---

## 1. What we built

| Ticket | What                                                                                   | PRs                    |
| ------ | -------------------------------------------------------------------------------------- | ---------------------- |
| WB-99  | 4 research tools on a notebook, one prompt and result shape, 5 topics                  | #283, #284, #285       |
| WB-100 | The agent as a LangGraph graph, with a Postgres checkpointer                           | #288 (setup), #292     |
| WB-101 | The agent on the Claude Agent SDK, with a hook that counts tool calls                  | #293                   |
| WB-102 | The agent on the OpenAI Agents SDK: a Researcher, a Writer and a remit guardrail       | #294, #297             |
| WB-103 | `npm run frameworks`, [the comparison](../frameworks.md) and the choice (D17)          | #296, this day's notes |
| WB-104 | The database MCP refuses more than one statement (found by Day 22's security reviewer) | #286                   |

## 2. From Linear tickets to fleet tasks

`/linear-fleet` (#278) reads the open tickets, skips the blocked ones, and splits each into briefs an agent can finish
alone. It files them as `fleet` issues, links them on the ticket, runs the fleet and closes the ticket when its issues
are merged. A person does the setup a fleet task may not: #288 added the LangGraph and OpenAI packages and the
`npm run frameworks` script.

| Wave | Tasks      | Tickets       | Result                                                               |
| ---- | ---------- | ------------- | -------------------------------------------------------------------- |
| 1    | F51 to F54 | WB-99, WB-104 | 3 merged alone; F53 went to a person (the reviewer couldn't read CI) |
| 2    | F55 to F57 | WB-100 to 102 | 3 merged alone, in 7 minutes                                         |
| 3    | F58        | WB-103        | Sent to a person after 2 reviews; 2 real findings, fixed by hand     |

## 3. The shared tools (WB-99)

`src/lib/frameworks/tools.ts` builds web_search, read_url, save_finding and write_report once, on a notebook. Without a
search key, web_search searches the knowledge base, and a document's address is `knowledge://section/slug`.
`researcher.ts` holds the instructions, the step limit (20) and the result shape, priced on Haiku. The 5 topics in
`content/eval/topics.json` are each answered by one document.

## 4. The 3 frameworks (WB-100 to WB-102)

- **LangGraph.js:** plan, research, tools and write nodes, with a conditional edge. Killed with `kill -9` after 6 s,
  the run had saved `next = ["tools"]` in Postgres. Started again on the same thread, it finished from there.
- **Claude Agent SDK:** the tools as an in-process MCP server, `query()` with no built-in tools and 20 turns at most.
  A `PreToolUse` hook counts every call.
- **OpenAI Agents SDK:** a Researcher hands off to a Writer. A guardrail with 20 subjects refuses "What is the capital
  of France?" before any model call. Tracing is off.

The fleet's tests use a fake model, so they missed 2 bugs that the live run found (#297):

- the handoff replayed Claude's thinking blocks to the Writer, and Claude refuses them under another prompt;
- the remit refused the time-off topic ("vacation" wasn't in it).

## 5. The comparison (WB-103)

| Framework | Runs | Tokens in | Tokens out | Dollars | Findings | Seconds (no stall) |
| --------- | ---: | --------: | ---------: | ------: | -------: | -----------------: |
| LangGraph |    5 |    43,530 |      6,211 | $0.0075 |       15 |                7–9 |
| Claude    |    5 |    96,351 |      6,596 | $0.0079 |       13 |               6–30 |
| OpenAI    |    4 |    53,928 |      6,780 | $0.0087 |       13 |               9–33 |

**The choice (D17):** LangGraph.js for a new agent loop. It sends the fewest tokens, and a killed run continues. The
Claude Agent SDK stays in the customer-reply pipeline. The full table and what each framework made easier and harder
are in [`docs/frameworks.md`](../frameworks.md).

## 6. The database MCP fix (WB-104)

The query tool ran SQL through the simple protocol, which accepts several statements, so
`SELECT 1) a; COMMIT; BEGIN READ WRITE; DELETE …` got past both read-only guards. `readOnlyQuery` now uses the extended
protocol (`simple: false`): Postgres refuses more than one statement, and a test shows the `requests` table unchanged.

## 7. Numbers

| What                       | Value                                |
| -------------------------- | ------------------------------------ |
| Fleet tasks                | 8, all merged (6 by the fleet alone) |
| PR to merge, waves 2 and 3 | 7 min (F55 to F57), 33 min (F58)     |
| Live comparison runs       | 14 of 15 passed, about $0.05 in all  |
| Tests                      | 1,175 → 1,211                        |

## 8. What we learned

- **A fake model proves the shape, not the provider.** 2 of the 3 frameworks passed their tests and still failed on
  Claude: replayed thinking blocks and a remit that missed a word.
- **The setup goes first, by a person.** Agents can't add packages, so wave 2 waited for #288.
- **A reviewer needs the same tools as its criterion.** F53's review couldn't run `gh pr checks`, so a green PR went to
  a person.
- **A network stall looks like a slow framework.** Times from a run with stalls measure the connection; the table
  marks them and keeps their tokens.

## 9. Open

- OpenAI on the vpn topic timed out 3 times (`headers timeout after 300000`), while its other 4 topics passed.
- A third read-only guard for the database MCP: a SELECT-only role (out of WB-104's scope).
