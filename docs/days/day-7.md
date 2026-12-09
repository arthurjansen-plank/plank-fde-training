# Day 7: Tools, a tool loop and a research chain

Dec 9 · PRs #66–#69 · Linear WB-31 to WB-34

## What we built

| Ticket | What                                                                   | PR  |
| ------ | ---------------------------------------------------------------------- | --- |
| WB-31  | A tool registry with `calculator` and `save_note` (`src/lib/tools.ts`) | #66 |
| WB-32  | `read_url` and `web_search`, with safe fetching (`src/lib/web.ts`)     | #67 |
| WB-33  | The tool loop on Anthropic and OpenAI                                  | #68 |
| WB-34  | `/research`, a chain that answers from the policies with citations     | #69 |

- **Registry** (#66): a tool has a name, a description that says _when_ to
  call it, a Zod input schema (sent as JSON Schema) and a `run` that returns
  text. `calculator` is a recursive-descent parser for `+ - * / % ^` and
  parentheses; it refuses what it can't read and non-finite results.
  `save_note` writes to a new `notes` table.
- **Web tools** (#67): `readPage` reads only public http(s) pages. It checks
  the address again when the socket connects, so a name that changes its
  answer (DNS rebinding) is refused. It follows redirects by hand, checking
  each hop, reads at most 512 KB and returns at most 8,000 characters.
  `web_search` (Brave) is registered only when `BRAVE_SEARCH_KEY` is set.
- **Tool loop** (#68): each provider's `stream` loops until the model
  answers in text. Anthropic gets `tool_result` blocks (`is_error` on
  failure); OpenAI gets `function_call_output` items by `call_id`, with the
  encrypted reasoning sent back. An unknown tool, bad input or a failure
  becomes an error result for the model to fix. After 8 rounds, one last
  call goes out with tools off. `npm run chat` shows each call, dimmed.
- **Research** (#69): Haiku plans which policies (and searches) to read,
  as JSON checked by Zod with one retry; code reads them; Sonnet extracts
  each source's facts and writes the answer with `[n]` after every fact.
  `/cost` counts every call. A new `refunds` policy holds the limit.

```text
you> /research How much can a support agent refund without approval?
A support agent can refund up to US$200 per order without approval [1].
Sources:
[1] Refunds policy, /policies/refunds
```

## Numbers

| Loop (branch → merge) | Coding | Total    |
| --------------------- | ------ | -------- |
| WB-31 tool registry   | 2:49   | **4:32** |
| WB-32 web tools       | 10:08  | 12:13    |
| WB-33 tool loop       | 6:24   | 8:06     |
| WB-34 research chain  | 5:07   | 6:21     |
| **Average**           | 6:07   | 7:48     |

- 1 of 4 loops within 6:00. Review rounds made the difference: WB-32 took
  6 Codex rounds, WB-33 took 2; WB-31 and WB-34 passed on the first.
- Tests: from 261 to 385 offline; live from 3 to 6 (1 skipped without an
  OpenAI key).
- Real runs: a chat turn with two calculator calls and a `save_note`
  $0.000828; `/research` on the refund question $0.006093 (Haiku plans,
  Sonnet extracts and writes).
- Codex review raised 7 findings, 6 on WB-32: DNS rebinding, missing
  reserved IPv4 ranges, IPv6 special ranges, two IPv6 spellings of an IPv4
  address, and, on WB-33, the loop dropping the last tool results at the
  round limit. All were fixed; one (another IPv4-in-IPv6 spelling) was a
  false positive, but led to simpler code.

## What we learned

- **An IPv6 allowlist beats a denylist.** Each Codex round found another
  IPv6 range or spelling that reached a private address. Allowing only
  global unicast (`2000::/3`, minus its special ranges) closed them all.
- **Checking a URL isn't enough; check what you connect to.** `fetch`
  resolves the name again after the check. A lookup in `node:http` that
  refuses private addresses runs at connect time; a test aims a rebinding
  name at a local server and proves it gets no request.
- **Node's `BlockList` matches IPv4 against `::ffff:0:0/96`.** Adding that
  IPv6 range blocked every IPv4 address; the tests caught it at once.
- **Don't throw away the last round.** Stopping at the round limit lost
  results the model had already paid for; a final call with
  `tool_choice: none` makes it answer with them.
- **Small model plans, large model writes.** The planner's JSON is checked
  in code before anything is read, so a bad plan costs one cheap retry,
  not a wrong answer.

## Open

- **Web search is off:** no `BRAVE_SEARCH_KEY` yet, so `/research` reads
  policies only.
- **OpenAI is still untested live:** no `OPENAI_API_KEY`.
- `/research` answers aren't kept in the chat history, so a follow-up
  question can't refer to them.
- A test note from the live chat is in the local `notes` table.
