# The research agent on 3 frameworks

Day 11's research agent was rebuilt 3 times, on LangGraph.js, the Claude Agent SDK and the OpenAI Agents SDK. All 3
use the same 4 tools (`src/lib/frameworks/tools.ts`), the same instructions and step limit
(`src/lib/frameworks/researcher.ts`) and the same model, Haiku. Only the loop around them differs. `npm run frameworks`
runs them on the 5 topics in `content/eval/topics.json` and saves each report in `.data/frameworks/`.

## The numbers

Run on 2026-12-21, on Haiku. Each run answered one topic from the knowledge base with a sourced report.

| Framework | Topic    | Seconds | Tool calls | Tokens in | Tokens out | Dollars | Findings |
| --------- | -------- | ------: | ---------: | --------: | ---------: | ------: | -------: |
| LangGraph | refunds  |     8.5 |          8 |     8,758 |      1,397 | $0.0016 |        3 |
| LangGraph | shipping |     7.4 |          8 |     9,187 |      1,122 | $0.0015 |        3 |
| LangGraph | time-off |     6.9 |          9 |     9,249 |      1,197 | $0.0015 |        3 |
| LangGraph | expenses |      —¹ |          7 |     8,045 |      1,240 | $0.0014 |        3 |
| LangGraph | vpn      |      —¹ |          7 |     8,291 |      1,255 | $0.0015 |        3 |
| Claude    | refunds  |    29.8 |          8 |    21,010 |      1,709 | $0.0017 |        3 |
| Claude    | shipping |    29.3 |          7 |    20,236 |      1,393 | $0.0017 |        2 |
| Claude    | time-off |     6.1 |          5 |    17,011 |        645 | $0.0011 |        2 |
| Claude    | expenses |      —¹ |          7 |    19,060 |      1,549 | $0.0018 |        3 |
| Claude    | vpn      |      —¹ |          7 |    19,034 |      1,300 | $0.0016 |        3 |
| OpenAI    | refunds  |    32.6 |          8 |    13,747 |      2,121 | $0.0024 |        4 |
| OpenAI    | shipping |    29.8 |          8 |    14,324 |      1,567 | $0.0022 |        3 |
| OpenAI    | time-off |     8.7 |          8 |    13,307 |      1,321 | $0.0020 |        3 |
| OpenAI    | expenses |    10.0 |          7 |    12,550 |      1,771 | $0.0021 |        3 |
| OpenAI    | vpn      |      —² |          — |         — |          — |       — |        — |

| Framework | Runs | Tool calls | Tokens in | Tokens out | Dollars | Findings |
| --------- | ---: | ---------: | --------: | ---------: | ------: | -------: |
| LangGraph |    5 |         39 |    43,530 |      6,211 | $0.0075 |       15 |
| Claude    |    5 |         34 |    96,351 |      6,596 | $0.0079 |       13 |
| OpenAI    |    4 |         31 |    53,928 |      6,780 | $0.0087 |       13 |

1. The connection to the API stalled during that run (DNS failures, then HTTP/2 timeouts), so its time measures the
   network, not the framework. Its tokens and dollars are right. The rows come from 3 runs of the command.
2. Failed 3 times in a row with `HTTP/2: "headers timeout after 300000"`, while the other topics passed. Open.

- **Tokens:** LangGraph sends the fewest, about 9,000 a run. OpenAI sends 1.5 times as many and Claude 2.2 times as
  many: the Agent SDK adds Claude Code's own system prompt and tool descriptions. Prompt caching keeps Claude's cost
  close to LangGraph's.
- **Time:** without network stalls, LangGraph took 7 to 9 s. The Claude Agent SDK takes about 20 s more, because each
  run starts a Claude Code process. OpenAI's 2 agents need 1 more model call for the handoff.
- **Quality:** all 14 reports cite `knowledge://` sources, with 2 to 4 findings each.

## What each made easier and harder

| Framework         | Easier                                                                                                                            | Harder                                                                                                                                                           |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| LangGraph.js      | A killed run continues: the Postgres checkpointer saved `next = ["tools"]`, and the same thread finished it. The loop is a graph. | The most code (300 lines): state, reducers, nodes and edges by hand. The tool loop is ours to write.                                                             |
| Claude Agent SDK  | The fewest lines (139): `query()` is Claude Code's loop. Hooks see every tool call.                                               | A Claude Code process per run (about 20 s), 2 times the input tokens, and a loop we can't inspect.                                                               |
| OpenAI Agents SDK | Handoffs between agents, and a guardrail that refuses a topic before any model call.                                              | On Claude through the AI SDK adapter, the handoff replayed thinking blocks that Claude refuses (fixed in #297). Tracing sends to OpenAI unless it is turned off. |

## The choice

LangGraph.js, for a new agent that needs a loop of its own (D17, in `brain/architecture/decisions.md`). It sends the
fewest tokens, and a killed run continues from its last saved step. The Claude Agent SDK stays where it is, in the
customer-reply pipeline (`src/lib/explainer.ts`). The analyst keeps its own loop.
