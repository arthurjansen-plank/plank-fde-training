# Day 8: The web chat on the AI SDK

Dec 9–10 · PRs #72–#78 · Linear WB-35 to WB-40

## What we built

| Ticket | What                                                           | PR  |
| ------ | -------------------------------------------------------------- | --- |
| WB-35  | `/api/chat` streams replies on Vercel's AI SDK, with the tools | #73 |
| WB-36  | `/chat`: Markdown, highlighted code and collapsible tool calls | #74 |
| WB-37  | Conversations kept in `localStorage`, with a sidebar           | #75 |
| WB-38  | `/admin/assistant`, the same chat in the console               | #76 |
| WB-40  | Limits on what the public chat can spend                       | #77 |
| WB-39  | `maxDuration = 60` and the deploy checks                       | #78 |

- **Browser sign-in** (#72, before the tickets): `ANTHROPIC_AUTH=login`
  uses the `ant auth login` token instead of a key, in the terminal and,
  later, the web route. The local `.env.local` no longer holds a key.
- **Route** (#73): `src/lib/web-chat.ts` maps the Day 7 tool registry into
  the SDK's `tool()` shape, so the terminal and the web share one set.
  `streamText` runs up to 8 steps and answers with
  `createUIMessageStreamResponse`; messages are checked with
  `safeValidateUIMessages`. `CHAT_MODEL` must be on the provider's list.
- **Window** (#74): `useChat` drives `Chat`; each tool part is a `ToolCall`
  labeled by its state (Calculating…, Done, Failed). The rules (labels,
  Enter to send, following the stream) live in `src/lib/chat-ui.ts`, tested
  without React; one test feeds a real stream's snapshots to the renderer.
- **Conversations** (#75): `useSyncExternalStore` over `localStorage`; the
  title is the first question. A new id comes from `crypto.randomUUID()`
  after `io()`, inside `<Suspense>`: the prerendered `/chat` holds only a
  placeholder, never an id shared by every visitor.
- **Console** (#76): the same `Chat` with the fixed id `admin-assistant`,
  so it never mixes with `/chat`'s random ids.
- **Spend limits** (#77): 10 requests a minute per `visitor` cookie and 30
  per IP (429 with `Retry-After`), 2,000 output tokens a reply, the last 20
  messages, a 200 KB body (413, read as a capped stream) and a 4,000
  character question. Each reply logs a `chat cost` line, never the text.
  `save_note` writes to the database, so the web leaves it out.
- **Deploy** (#78): `maxDuration = 60`, since a tool loop can outlast the
  default function time.

## Numbers

| Loop (branch → merge) | Coding | Total    |
| --------------------- | ------ | -------- |
| WB-35 chat route      | 12:24  | 14:45    |
| WB-36 chat window     | 958:54 | 961:48   |
| WB-37 conversations   | 5:25   | 7:20     |
| WB-38 console         | 2:02   | **3:38** |
| WB-40 spend limits    | 7:15   | 10:28    |
| WB-39 deploy          | 27:54  | 28:41    |
| **Average, no WB-36** | 11:00  | 12:58    |

- 1 of 6 loops within 6:00. WB-36 waited overnight for approval; WB-39
  waited for the Vercel settings and a preview check by hand.
- Tests: 435 offline at the end of the day (385 after Day 7).
- Codex raised 9 findings: on WB-35, public spend (it became WB-40) and an
  unchecked `CHAT_MODEL`; one mobile gap on WB-37 (no delete on a phone);
  on WB-40, unbounded message size and a body read whole before the size
  check. Two were false positives (a tool error stopping the stream, and
  Jump to latest not scrolling); one was kept on purpose (invalid requests
  count toward the rate limit, so they can't flood it).
- Production: `/api/health` answers `database: ok` on the last commit.

## What we learned

- **A public route needs a budget before it ships.** Every request calls a
  paid model with up to 8 steps; a rate limit, a token cap, a history cap
  and a size cap each close a different way to run up the bill.
- **Count the bytes while reading, not after.** `request.text()` holds the
  whole body before any check; reading the stream stops at the cap even
  when `Content-Length` lies.
- **Random values and prerendering don't mix.** With Cache Components, a
  `randomUUID()` in render would be baked into the static page for every
  visitor; `io()` inside `<Suspense>` keeps it per visitor, and the build
  output proves it.
- **Keep UI rules outside React.** Labels, keys and scroll math as plain
  functions are tested in milliseconds; the components stay thin.
- **Vercel previews are private.** Deployment protection answers a 302 to
  anyone not signed in, so a preview check is the owner's, in a browser.

## Open

- **Production chat waits for a key:** the Vercel project has no
  `ANTHROPIC_API_KEY` for Production, so `/api/chat` fails there. Add it
  (and `CHAT_MODEL=claude-haiku-5-5`), redeploy, and ask a tool question.
- Rate limits are in memory, one count per server instance; a shared store
  (Postgres or Vercel KV) is the durable fix.
- `/admin/assistant` has no sign-in yet, so it uses the public tools.
- Still no `OPENAI_API_KEY` or `BRAVE_SEARCH_KEY`.
