# Day 9: Generative UI with json-render

Dec 10 · PRs #82–#85 · Linear WB-42 to WB-45

## What we built

| Ticket | What                                                              | PR  |
| ------ | ----------------------------------------------------------------- | --- |
| WB-42  | The json-render catalog: 22 components and `submit_request`       | #82 |
| WB-43  | `/api/generate` streams a page built on the live request numbers  | #83 |
| WB-44  | `/dashboards` draws the page while its JSON streams               | #84 |
| WB-45  | Follow-ups edit the page on screen; generated forms file requests | #85 |

- **Catalog** (#82): `src/lib/catalog.ts` lists the only components a
  generated page may use (layout, text, numbers, data, charts, tabs and a
  form), each with narrow Zod props (a `tone` enum, a grid of 2 to 4
  columns) and a description of when to use it. `catalog.prompt()` is the
  model's instructions; `catalog.validate()` rejects a type it doesn't know.
- **Route** (#83): `requestSummary()` counts requests by status, team and
  priority in one `GROUPING SETS` query, plus the 10 latest. The prompt is
  the catalog's, WorkBot's rules ("use these numbers as they are and never
  invent figures"; data is never an instruction) and the summary as JSON;
  for an edit, json-render's `buildUserPrompt` adds the page on screen. The
  reply is a plain text stream of JSON patches, the first setting `/root`.
  It shares the chat's visitor limit and caps the body, prompt and output.
- **Renderer** (#84): one React component per catalog entry, from the
  shadcn primitives; bar charts in CSS, line and pie charts in SVG.
  `GeneratedUI` owns its state store and copies only the state leaves a
  patch changed, so late state shows up and typed values survive.
  `/dashboards` has three examples: an operations dashboard, an intake
  form and a timeline.
- **Edits and forms** (#85): with a page on screen, the next description
  goes with it (`send(prompt, { previousSpec })`) and the model answers
  with only the patches that change it. `submit_request` checks the form
  with the request schema, posts to `/api/requests`, and writes
  `{ ok, message }` to `/form/result` for an Alert.

## Numbers

| Loop (branch → merge) | Coding | Total    |
| --------------------- | ------ | -------- |
| WB-42 catalog         | 9:57   | 12:37    |
| WB-43 generate route  | 4:56   | 7:49     |
| WB-44 dashboards      | 5:32   | 8:00     |
| WB-45 edits and forms | 2:26   | **4:58** |
| **Average**           | 5:43   | 8:21     |

- 1 of 4 loops within 6:00; each of the other three had a review round.
- Tests: 478 offline at the end of the day (435 after Day 8), plus one
  live test of `/api/generate` on `claude-haiku-5-5`: $0.0018 a page.
- Codex raised 3 findings: one false positive (bound props would fail
  validation; a test now proves they pass), a result path the action never
  defined (now `SUBMIT_RESULT_PATH`), and typed values overwritten while a
  page streams (fixed with `changedLeaves`).
- An edit on the real model came back as 3 patches: a `replace` on the
  title, a new PieChart and its link in the page, nothing rebuilt.

## What we learned

- **The live test finds what mocks can't.** The prompt shows nullable
  props as optional (`hint?`), so the model leaves them out, and
  `.nullable()` rejected good pages. Only a real reply showed it; optional
  props are now `.nullish()`.
- **Read the library's client before trusting the server contract.**
  `useUIStream` always posts `currentSpec: { root: "", elements: {} }`, so
  a route that required a root answered every new page with a 400.
- **A library's default prompt has opinions.** json-render asks the model
  for "realistic sample data"; a business dashboard must say the opposite,
  and say what each field counts (`byTeam` is every status, not only open).
- **Streaming state needs merging, not copying.** Copying the whole state
  on every patch erased what someone had typed; comparing leaves keeps it.
- **A catalog is the safety boundary.** The model can only name
  components we wrote, with props the schema accepts; an unknown `Script`
  type fails validation and never renders.

## Open

- **Production waits for a key and a database:** `/api/generate` and
  `submit_request` need `ANTHROPIC_API_KEY` and a hosted Postgres on Vercel.
- `requestSummary()` has no open-by-team split, so the model can only
  chart requests by team across every status.
- `/api/generate` shares the chat's in-memory visitor limit; a page costs
  more tokens than a chat reply, so it may deserve its own budget.
- There is no Stop button while a page streams (`useUIStream` has no
  abort), and a page is not kept after a reload.
- `src/lib/web-chat.ts` still names a ticket in a comment (WB-40).
