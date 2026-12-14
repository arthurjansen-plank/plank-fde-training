# Day 13: Agentic retrieval

> **Dec 14** · PRs [#108](https://github.com/arthurjansen-plank/plank-fde-training/pull/108)–[#114](https://github.com/arthurjansen-plank/plank-fde-training/pull/114) · Linear WB-58 to WB-61
>
> The 9 policies became a **52-document knowledge base** in 5 sections,
> indexed for search **by words and by meaning**. Models now read it like a
> **filesystem** (`find`, `ls`, `cat`, `grep`), and each reader sees only its
> sections. Then the same 10 questions were answered two ways: the **5
> closest chunks in one call**, and the **investigation agent exploring**
> with the tools. Both got every question right; the agent cost about 18×
> the tokens.

**Contents**

1. [The idea in one minute](#1-the-idea-in-one-minute)
2. [How it fits together](#2-how-it-fits-together)
3. [Step 1: a 52-document knowledge base (WB-58)](#3-step-1-a-52-document-knowledge-base-wb-58)
4. [Step 2: words and meaning (WB-59)](#4-step-2-words-and-meaning-wb-59)
5. [Step 3: the knowledge base as a filesystem (WB-60)](#5-step-3-the-knowledge-base-as-a-filesystem-wb-60)
6. [Step 4: top-5 against the agent (WB-61)](#6-step-4-top-5-against-the-agent-wb-61)
7. [The 20 graded answers](#7-the-20-graded-answers)
8. [What Codex found](#8-what-codex-found)
9. [How to run it, test it and change it](#9-how-to-run-it-test-it-and-change-it)
10. [Numbers](#10-numbers)
11. [What we learned](#11-what-we-learned)
12. [Open](#12-open)
13. [File map](#13-file-map)

---

## 1. The idea in one minute

| Way                     | What the model gets                              | Calls  | Good when                                                       |
| ----------------------- | ------------------------------------------------ | ------ | --------------------------------------------------------------- |
| **Top-k** (classic RAG) | The k chunks closest to the question, pasted in  | 1      | Each answer sits in a few self-contained sections               |
| **Agentic retrieval**   | Tools to search, list, read and grep, and a goal | 3 to 5 | The answer is spread out, buried, or needs a reference followed |

Search runs two ways under both:

- **By words:** Postgres full-text search (`tsvector`), any word of the
  question, ranked by how many match.
- **By meaning:** each chunk's embedding from Voyage AI (`voyage-3.5`, 1,024
  numbers), compared by cosine distance in pgvector. "My parcel got
  smashed" finds "damaged on arrival", which shares no word with it.

---

## 2. How it fits together

```mermaid
flowchart LR
  D["content/knowledge/<section>/<slug>.md (52)"] --> C["chunksOf: one chunk per ## section (206)"]
  C --> I["indexKnowledge: chunks table (tsvector + vector(1024))"]
  I --> F["find(question, embedder, sections)"]
  F --> T["top-5: 5 chunks, one call"]
  F --> K["knowledgeTools: find, ls, cat, grep"]
  K --> A["investigation agent (all 5 sections)"]
  K --> W["web chat, reply pipeline (faq + policies)"]
```

---

## 3. Step 1: a 52-document knowledge base (WB-58)

`content/knowledge/<section>/<slug>.md`, front matter `title`, `summary`,
`owner`, `updated`:

| Section    | Documents | Holds                                                         |
| ---------- | --------- | ------------------------------------------------------------- |
| `policies` | 9         | The 8 from Day 4 and refunds from Day 10, moved with `git mv` |
| `manuals`  | 12        | Billing tool, returns, shipping, escalation, invoices…        |
| `it`       | 12        | Laptop setup, VPN, password manager, lost device…             |
| `faq`      | 10        | Customer questions: orders, returns, refunds, warranty…       |
| `people`   | 9         | First week, benefits, pay, probation, leaving…                |

- The figures agree everywhere: $200 refunds, 60 days, 1 hour to report a
  lost device, 25 vacation days.
- Some answers span documents on purpose, for step 4: a refund is smaller
  than the price because of the 15% restocking fee (returns manual, refunds
  FAQ), while the $200 limit is in the policy.
- **One rule for writers: a heading must stand on its own.** A chunk is one
  section, and its heading is all the context it carries. 13 policy headings
  were renamed ("Hotels" → "Hotels and nightly limits").
- `src/lib/knowledge.ts` reads them (`listDocuments`, `getDocument`);
  `policies.ts` became its view of one section for the `/policies` pages.

---

## 4. Step 2: words and meaning (WB-59)

| Function                              | Does                                                                                        |
| ------------------------------------- | ------------------------------------------------------------------------------------------- |
| `chunksOf(document)`                  | One chunk per `##` section, id `<path>#<anchor>`; the title and heading go in front         |
| `indexKnowledge(embedder?)`           | Upserts every chunk into `chunks`, with the vector when an embedder is given                |
| `find(question, embedder, sections?)` | By meaning when the index has that embedder's vectors, else by words; builds an empty index |
| `grep(pattern, path?, sections?)`     | A case-insensitive regex over the raw text, each match with its heading and line            |

```text
$ npm run knowledge:index
Indexed 52 documents into 206 chunks, with voyage-3.5 embeddings, in 3.2s.
```

**Voyage's free tier allows 3 requests and 10,000 tokens a minute** (#110).
The first real index was one batch of about 20,000 tokens and got a 429. Now
batches stop at about 6,000 tokens, and a 429 waits (`Retry-After`, or 20
seconds × the attempt) and asks again: 6 tries for indexing, 1 for a
question. If a question still can't be embedded, `find` searches by words.

| Question                                      | Top hit by words                              | By meaning                                      |
| --------------------------------------------- | --------------------------------------------- | ----------------------------------------------- |
| "my parcel got smashed in transit"            | `faq/damaged-items#my-parcel-never-arrived` ✗ | `manuals/damaged-shipments#damaged-on-arrival…` |
| "How long do I have to report a lost laptop?" | the right section is 4th                      | 3rd                                             |

PGlite (the tests' in-memory Postgres) loads pgvector from
`@electric-sql/pglite-pgvector`; local Postgres needs `brew install pgvector`.

---

## 5. Step 3: the knowledge base as a filesystem (WB-60)

`knowledgeTools({ sections, embedder })`, from coarse to fine:

| Tool   | Input                   | Returns                                                                  |
| ------ | ----------------------- | ------------------------------------------------------------------------ |
| `find` | `query`, `limit` (≤ 10) | The best sections: path, score, first words                              |
| `ls`   | `path` (default `/`)    | Sections → documents with summaries → a document's section paths         |
| `cat`  | `path`                  | One section (`policies/refunds#who-can-refund-what`) or a whole document |
| `grep` | `pattern`, `path?`      | Matching lines as `path#heading:line: text`                              |

**Who reads what is enforced in the tools, not the prompt.** A path outside
the reader's sections answers "Nothing at …", exactly like a missing one, so
a customer can't even learn that `manuals/billing-tool` exists.

| Set               | Used by                                 | Knowledge sections | Also                                                               |
| ----------------- | --------------------------------------- | ------------------ | ------------------------------------------------------------------ |
| `employeeTools()` | `npm run chat`, the investigation agent | all 5              | calculator, `read_url`, `save_note`, `web_search` with a Brave key |
| `customerTools()` | the public web chat                     | `faq`, `policies`  | calculator, `read_url`                                             |

The reply pipeline's researcher gets the customer sections too, since its
facts go to a customer. `search_knowledge_base` and `read_policy` are gone.

**`grep` runs a regex the model writes, in a public route.** JavaScript's
`RegExp` has no time limit, and `(a+)+$` can backtrack for hours (ReDoS).
`grep` now uses [re2js](https://github.com/le0pard/re2js), a port of Google's
RE2 that matches in linear time whatever the pattern (#112). On a line of
1,000 `a`s, `(a+)+$` takes 2 ms. Backreferences and lookarounds are refused.

---

## 6. Step 4: top-5 against the agent (WB-61)

`npm run compare:retrieval` (`src/lib/compare-retrieval.ts`) answers 10
questions both ways, on Haiku, from the same Voyage index:

- **top-5:** `find` the 5 closest chunks, paste them under their paths into
  one call (`TOP_K_SYSTEM`: cite the section after each fact).
- **agent:** the investigation agent with `find`, `ls`, `cat`, `grep`, up
  to 12 steps, no web.

Each question was written to trip one way up: the document's words differ
from the question's, the facts sit in two sections or two documents, a
threshold must be applied, or the right figure sits next to a similar one.

**One grading rule** (`grade`): an answer is correct when it states every
fact the documents give **and** cites a real section (`<doc>#<anchor>`,
checked against the index) of a document that holds it. A document's path
alone, or an anchor that doesn't exist, isn't a citation (#114).

---

## 7. The 20 graded answers

Run on Dec 14 with Voyage embeddings (Q1 to Q8 in one run; Q9 and Q10 again
alone, after a second run in parallel pushed them over Voyage's rate limit).

| Q   | Question (what it tests)                                                    | Needs                  | top-5                              | agent                                |
| --- | --------------------------------------------------------------------------- | ---------------------- | ---------------------------------- | ------------------------------------ |
| 1   | Refund without approval? (one fact, one section)                            | US$200                 | ✓ 1,059 tokens                     | ✓ 16,274 tokens, 4 steps             |
| 2   | Opened printer, how much back? (restocking fee, other words)                | 15%                    | ✓ 1,169                            | ✓ 18,993, 4 steps                    |
| 3   | Lost laptop: report by when, loaner when? (two sections)                    | 1 hour, same day       | ✓ 1,076                            | ✓ 18,350, 4 steps                    |
| 4   | Gym membership paid? ("wellbeing allowance")                                | US$50                  | ✓ 866                              | ✓ 17,067, 4 steps                    |
| 5   | Unpaid invoice: late fee, hold after? (4 documents)                         | 1.5%, 45 days          | ✓ 1,003                            | ✓ 16,796, 4 steps                    |
| 6   | VPN app name, session length? (two sections)                                | FieldLink, 12 hours    | ✓ 803                              | ✓ 13,675, 4 steps                    |
| 7   | Vacation days; do closure days count? (policy + people guide)               | 25, closure days extra | ✓ 814                              | ✓ 16,791, 4 steps                    |
| 8   | 3-year-old laptop; who approves a US$120 dock? (a threshold)                | 3 years, Operations    | ✓ 973                              | ✓ 18,798, 4 steps                    |
| 9   | Tracking still for a week: what now, when lost? ("a week" vs business days) | 5 and 10 business days | ✓ 1,126                            | ✓ 18,824, 4 steps                    |
| 10  | Biggest discount a team lead can give? (20% next to 10%)                    | 20%                    | ✓ 817                              | ✓ 18,415, 4 steps                    |
|     | **Total**                                                                   |                        | **10/10 · 9,706 tokens · $0.0021** | **10/10 · 173,983 tokens · $0.0218** |

**Questions one approach got wrong: none.** Top-5 answered all 10 in one
call each; the agent took 4 model calls each (2 `find`s or a `grep`, 2 or
3 `cat`s, then the report) and used **about 18× the tokens** and 10× the
dollars for the same grade.

Where the agent's answers differed was **breadth**: it added the next
rule (Finance replies within 2 days, the warehouse checks returns within
2 working days) and named what the sources don't say ("whether the
once-per-90-days limit also applies to team leads"). Top-5 stayed on the
question. Neither invented a figure.

---

## 8. What Codex found

| PR   | Finding                                                                    | Outcome                                              |
| ---- | -------------------------------------------------------------------------- | ---------------------------------------------------- |
| #111 | `grep` runs any regex the model writes: `(a+)+$` stalls the server (ReDoS) | Fixed in #112 with RE2 (the fix missed #111's merge) |
| #112 | The first fix, a pattern denylist, still let `a*a*a*a*b` through           | Fixed: the denylist went, RE2 made it unnecessary    |
| #113 | A document's path with no section counted as a citation                    | Fixed in #114: a citation needs `#<anchor>`          |
| #113 | A made-up anchor (`policies/refunds#anything`) counted as a citation       | Fixed in #114: the anchor must be a real section     |

---

## 9. How to run it, test it and change it

- **Rebuild the index:** `npm run knowledge:index` (with `VOYAGE_API_KEY`
  for vectors; without it, words only).
- **The comparison:** `npm run compare:retrieval` (about 10 minutes, $0.03),
  `-- --only 3` for one question, `-- --words` to compare without Voyage.
  **Run one at a time:** two runs share Voyage's 3 requests a minute, and the
  loser falls back to word search without stopping.
- **Explore as a customer:** `npm run dev`, then ask `/chat` "ls /": you see
  `policies/` and `faq/` only.
- **Tests:** `npm test -- src/lib/__tests__/knowledge-tools.test.ts src/lib/__tests__/compare-retrieval.test.ts`.
- **A new document:** a `.md` under its section with the 4 front matter
  fields and headings that stand alone (`content/knowledge/CLAUDE.md`), then
  `npm run knowledge:index`. The content test checks it.
- **A new question:** add it to `QUESTIONS` with its facts as patterns and
  the documents that hold them.

---

## 10. Numbers

| Loop (branch → merge)   | Coding | Total | Review rounds |
| ----------------------- | ------ | ----- | ------------- |
| WB-58 knowledge base    | 6:17   | 8:09  | 1             |
| WB-59 index             | 10:25  | 12:38 | 1             |
| WB-59 Voyage rate limit | 4:06   | 5:39  | 1             |
| WB-60 filesystem tools  | 19:51  | 22:02 | 3 (Codex: 1)  |
| WB-61 comparison        | 13:33  | 15:40 | 3 (Codex: 2)  |
| **Average**             | 10:50  | 12:50 |               |

The two follow-ups (#112 RE2, #114 grading) were merged outside the timed
loop.

- Tickets within the 6:00 target: 1 of 5 loops (the rate-limit fix).
- Knowledge base: 52 documents, 206 chunks; indexing with Voyage, 3.2 s.
- Tests: **659** offline at the end of the day (602 on Day 12).
- Code: about 2,600 lines added under `src/` and `cli/` (39 files), plus
  the 43 new documents.
- Comparison: top-5 10/10, 9,706 tokens, $0.0021; agent 10/10,
  173,983 tokens, $0.0218 (Haiku; about 10 minutes, with Voyage paced).
- Codex: 4 findings, 4 fixed.

---

## 11. What we learned

- **Write the documents for the chunker.** One topic per section and a
  heading that stands alone made each chunk a full answer, so plain top-5
  answered every question, even the ones written to defeat it.
- **Agentic retrieval buys reach, not accuracy, on a tidy corpus.** The
  agent got the same grade for about 18× the tokens. It earns its price
  when the answer is outside the top 5: buried, spread wide, or behind a
  reference to follow.
- **Meaning beats words on paraphrase.** "Smashed" finds "damaged" only by
  meaning; word search still matters for exact figures and names (`grep`).
- **Put access in the tools.** A path outside your sections answers like a
  missing one; no prompt can talk its way past that.
- **A regex from a model is untrusted input.** Use an engine with linear
  time (RE2), not a denylist of bad patterns.
- **Grade the citation, not just the figure.** A rule that accepts a
  document's path or any anchor rewards a model that guesses.
- **A rate limit is shared.** Two runs on one free key quietly degraded
  each other; the fallback hid it until we read the log.

---

## 12. Open

- **The refunds policy contradicts itself:** "Who can refund what" sends
  US$200.01 to US$1,000 to a team lead; "How to refund" sends anything over
  your limit to Finance. Found by the investigation agent; not fixed.
- **Harder questions:** this set never pushed an answer out of the top 5.
  Questions that need a reference followed, or a figure buried in a long
  section, would show where the agent earns its tokens.
- **The fallback to words is silent** to the caller: a comparison run
  can't tell that some answers used word search. It only logs.
- **Voyage without a payment method** allows 3 requests a minute; a
  10-question run takes about 10 minutes.
- Production still needs `ANTHROPIC_API_KEY`, `VOYAGE_API_KEY` and a hosted
  Postgres with pgvector on Vercel.

---

## 13. File map

| File                                    | Role                                                                  |
| --------------------------------------- | --------------------------------------------------------------------- |
| `content/knowledge/<section>/<slug>.md` | The 52 documents                                                      |
| `content/knowledge/CLAUDE.md`           | Sections, front matter, headings that stand alone                     |
| `src/lib/knowledge.ts`                  | Read, chunk, index, `find`, `grep`                                    |
| `src/lib/policies.ts`                   | The `policies` section for the `/policies` pages                      |
| `src/lib/embeddings.ts`                 | `voyage-3.5` over HTTP: batches, retries, `paced`                     |
| `src/lib/schema.ts`                     | `vector` extension and the `chunks` table                             |
| `src/lib/knowledge-tools.ts`            | `find`, `ls`, `cat`, `grep` by section; `customerSections`            |
| `src/lib/tool.ts`, `src/lib/tools.ts`   | What a tool is; `employeeTools()` and `customerTools()`               |
| `src/lib/compare-retrieval.ts`          | `QUESTIONS`, `grade`, `answerTopK`, `answerAgent`, `compareRetrieval` |
| `cli/knowledge-index.ts`                | `npm run knowledge:index`                                             |
| `cli/compare-retrieval.ts`              | `npm run compare:retrieval`                                           |
