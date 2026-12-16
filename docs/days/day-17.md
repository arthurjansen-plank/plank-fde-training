# Day 17: A document interpreter

> **Dec 16** · PRs [#136](https://github.com/arthurjansen-plank/plank-fde-training/pull/136)–[#139](https://github.com/arthurjansen-plank/plank-fde-training/pull/139) · Linear WB-74 to WB-77
>
> After the voice and video interpreters, a **document interpreter**: an
> invoice, an email, a letter or a job posting, as a PDF, an image, a text
> or a page, becomes a **typed record**. Each field has a confidence, and
> the doubtful ones go to a person.
>
> The model fills a **Zod schema**, not free text. When its record doesn't
> fit, the validation error goes back to it, up to 3 attempts. An **eval on
> 18 labeled documents** puts a number on it. On `/requests/new`, **File it
> from a document** turns a PDF into a request for the right team, with the
> record on the request and **Check** on the fields to review.

**Contents**

1. [The idea in one minute](#1-the-idea-in-one-minute)
2. [How it fits together](#2-how-it-fits-together)
3. [Step 1: the 4 schemas (WB-74)](#3-step-1-the-4-schemas-wb-74)
4. [Step 2: the engine, with validation and retry (WB-75)](#4-step-2-the-engine-with-validation-and-retry-wb-75)
5. [Step 3: the eval on 18 documents (WB-76)](#5-step-3-the-eval-on-18-documents-wb-76)
6. [Step 4: documents filed as requests (WB-77)](#6-step-4-documents-filed-as-requests-wb-77)
7. [What the real runs and Codex found](#7-what-the-real-runs-and-codex-found)
8. [How to run it, test it and change it](#8-how-to-run-it-test-it-and-change-it)
9. [What we learned](#9-what-we-learned)
10. [Open](#10-open)
11. [File map](#11-file-map)

---

## 1. The idea in one minute

| Step        | Takes in                          | Gives back                                           | Where                  | Ticket |
| ----------- | --------------------------------- | ---------------------------------------------------- | ---------------------- | ------ |
| **Schemas** | —                                 | 4 Zod schemas the model fills in                     | `document-model.ts`    | WB-74  |
| **Engine**  | A text, a URL, a PDF or an image  | The kind, a record, a confidence per field, `review` | `npm run extract`      | WB-75  |
| **Eval**    | 18 labeled documents              | Kinds right and fields right, with the percentage    | `npm run extract:eval` | WB-76  |
| **Intake**  | A PDF or image on `/requests/new` | A request for the right team, with its record        | `POST /api/documents`  | WB-77  |

The model reads PDFs and images itself, so there is **no OCR and no
pdf-parse**: a file goes in as a file part.

---

## 2. How it fits together

```mermaid
flowchart LR
  S["text · URL · PDF · image"] --> P["prepare (a page fetched once)"]
  P --> C["classify: invoice | email | letter | job"]
  C --> E["extract(schemas[kind])"]
  E -->|"doesn't fit"| R["error back to the model (≤ 3 calls)"]
  R --> E
  E --> D["data + confidence → review (< 0.7)"]
  D --> T["toRequest: team, priority, title"]
  T --> Q[("requests + documents")]
  Q --> V["/requests/&lt;id&gt;: Documents, Check"]
```

It is the routing workflow: a cheap first call names the kind, and the kind
picks the schema of the second call.

---

## 3. Step 1: the 4 schemas (WB-74)

`src/lib/document-model.ts` holds `Invoice`, `Email`, `Letter` (letters and
filled forms) and `JobPosting`, keyed by kind in `schemas`.

- **Every field has a `describe()`**, which the model reads as the JSON
  Schema's description. A test walks each schema and fails on any field
  without one. It caught a real slip: `describe()` before `nullable()` put
  the description inside the `anyOf`, where it doesn't belong to the field.
- **`nullable()` where a document may be silent** (a due date, a tax), so
  the model has an honest answer instead of inventing one.
- **Enums say what each value means.** "complaint: something went wrong …
  even if it also asks for a fix or a refund" keeps a damaged delivery a
  complaint.
- **Zod checks the format:** dates as `YYYY-MM-DD`, currencies as ISO 4217,
  amounts as numbers.

---

## 4. Step 2: the engine, with validation and retry (WB-75)

`extract(source, schema, model, { attempts, threshold })` in
`src/lib/extract.ts` wraps the schema as `{ data, confidence: [{ field,
score }] }` and calls `Output.object`.

- **Retry with the error.** On `NoObjectGeneratedError`, the raw text goes
  back as an assistant message, then "That did not match the schema:
  `<reason>`", where the reason lists each Zod issue with its path. After 3
  calls it throws `ExtractionError`. Any other error (a 529, the network)
  passes straight through after 1 call.
- **`review`** lists the fields under 0.7, or with no score.
- **`classify`** is a one-field enum whose descriptions are `KIND_LABELS`.
- **`prepare`** fetches a URL once through `web.ts`, so classify and
  extract read the same page.

```text
$ npm run extract content/eval/documents/email-1.txt
email (classified)
{ "from": "marta.kowalski@brightpath-dental.example", "intent": "complaint", "urgency": "high", … }
1 attempt · $0.0005
```

The live test rendered an invoice to a PDF and a form to a PNG with Chrome;
all fields came back right, for $0.0014.

---

## 5. Step 3: the eval on 18 documents (WB-76)

`content/eval/documents` holds 18 documents and `expected.json`:

| Kind     | Documents                                                                         |
| -------- | --------------------------------------------------------------------------------- |
| Invoices | A table (USD), prose (EUR), UK dates (GBP), a paid receipt, a bilingual one (BRL) |
| Emails   | A complaint, an FYI, a question, a past-due reminder, a leave request             |
| Jobs     | Hourly (USD, NOK), monthly (BRL), yearly (EUR, GBP); remote, hybrid, onsite       |
| Letters  | A lease renewal, a filled IT access form, a fire inspection notice                |

`npm run extract:eval` has Chrome render each one (a PDF for an invoice, a
PNG otherwise, so the repo keeps no binaries), classifies it, extracts it
with **its expected kind's schema** (so a wrong kind doesn't hide the field
score) and compares field by field with `same`.

Each document scores 5 fields, 90 in all, with job titles labeled whole
and each email's list of requests (`actions`) scored.

| Run | Kinds right     | Fields right   | Cost    | Time |
| --- | --------------- | -------------- | ------- | ---- |
| 1   | 18 of 18 (100%) | 87 of 90 (97%) | $0.0121 | 23 s |
| 2   | 18 of 18 (100%) | 87 of 90 (97%) | $0.0123 | 22 s |

The same as the course's reference run (87 of 90). The 3 misses are free-text
request lists: the model writes "Approve annual leave from Monday 4 January
… in the HR system" for "approve the leave in the HR system", the same
request in other words, which containment can't match.

**The labels came first.** The first version of the set scored 95 fields
and read 100%: titles matched by a shorter label, and no free-text lists. It
measured less, not better. Relabeled to the reference's rules, one more
label failed (a form's `requested`: "access", which the form never states)
and was replaced by one it does state.

---

## 6. Step 4: documents filed as requests (WB-77)

- **`toRequest`**:
  - an invoice goes to **finance**, titled "Pay Acme Supplies Co. invoice INV-4471, USD 1,551.35";
  - an email's complaint or question goes to **support**, at the email's urgency;
  - everything else goes to **operations**.
- **`ingest`** runs prepare, classify, extract, `createRequest` and `saveDocument`. If the document can't be saved, the request is deleted, so no request is left without its record.
- **The `documents` table** keeps the kind, name, data, confidence and review (cascade on delete). The file itself isn't kept.
- **`POST /api/documents`** takes `{text}`, `{url}` or form-data `document`, with the chat's rate limit and a 110 s deadline. It answers 201, 400, 413, 429, 502 or 504.
- **`FileUpload`** is Day 16's recording upload, generalized. It serves both Attach a recording and **File it from a document**, whose Server Action redirects to the new request.
- **The Documents section** shows each field, its confidence, and **Check** on each field in `review`.

In Chrome, everything real:

| Step                           | Result                                                                             |
| ------------------------------ | ---------------------------------------------------------------------------------- |
| Choose `invoice-1.pdf`         | The button disabled with "Reading the document…"                                   |
| 3.9 s later                    | `/requests/<id>`: "Pay Acme Supplies Co. invoice INV-4471, USD 1,551.35" · Finance |
| Documents                      | 9 fields, 96–98%: nothing to check on a clean invoice                              |
| `POST {text}` of the complaint | 201: "Order 88213 arrived damaged - clinic opens Thursday" · support · high        |
| `POST {url}` on localhost      | 400                                                                                |

---

## 7. What the real runs and Codex found

| Where       | Finding                                                                          | Outcome                                                   |
| ----------- | -------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Test        | `describe()` before `nullable()` hid the description in the `anyOf`              | Fixed: `describe()` last; a test checks every field       |
| #137, Codex | A URL was fetched twice, for classify and extract (P2)                           | Fixed: `prepare` fetches once                             |
| #137, Codex | `attempts: 0` threw a misleading `ExtractionError` (P2)                          | Fixed: a `RangeError` before any call                     |
| #137, Codex | Provider and network errors retried and masked (P1)                              | Disproved: a test shows a 529 passes through after 1 call |
| Chrome      | A running dev server lacked the new table; a request was left without its record | Fixed: `ingest` deletes the request when the save fails   |
| #139, Codex | The Server Action had no deadline for up to 4 model calls (P1)                   | Fixed: 110 s; a message, or 504 on the route              |
| #139, Codex | A file's declared type was trusted (P2)                                          | Fixed: `sniff` reads the first bytes                      |

Codex found nothing on #136 and #138: 5 findings in all, 4 fixed and 1
disproved.

---

## 8. How to run it, test it and change it

- **One document:** `npm run extract <file or url> [-- --as invoice]`.
- **The eval:** `npm run extract:eval [-- --only invoice-2]`, about $0.012.
- **On the site:** `/requests/new`, File it from a document. A running
  `next dev` needs a restart (or a fresh connection) for the `documents`
  table.
- **Tests:** `npm test -- document extract` (the filter matches paths, and
  the tests live in `__tests__/`); live: `npm run test:live --
src/lib/__tests__/extract.live.test.ts`.
- **A new kind:** a schema in `document-model.ts` (described, with
  `nullable()` where it may be silent), a `KIND_LABELS` line, a case in
  `toRequest`, and labeled documents in the eval.

---

## 9. What we learned

- **Descriptions are the prompt.** The model reads the schema; a field
  without a description is a field it guesses.
- **Let the model say "not stated".** `nullable()` beats an invented date.
- **Feed the error back.** A validation error with its path is a precise
  instruction for the next attempt.
- **A grader must fail things.** Tests for what `same` refuses keep the
  eval from passing everything.
- **Know what the number measures.** Lenient labels read 95 of 95; labels
  as strict as the reference's read 87 of 90. The engine didn't change.
- **Two writes that belong together must fail together.**
- **Trust bytes, not names.** A file's type is what its first bytes say.

---

## 10. Open

- **The Check badge on a real document**: the clean invoice had nothing
  doubtful. A blurry photo or a handwritten form would show it.
- **A harder eval set**: scans, handwriting, multi-page PDFs; a model
  grader for free-text lists.
- **The 0.7 threshold** is a guess; the eval could tune it.
- **The rate limit** is per server instance, in memory, like the chat's.

---

## 11. File map

| File                                                                 | Role                                                                |
| -------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `src/lib/document-model.ts`                                          | The 4 schemas, `KINDS`, `KIND_LABELS`                               |
| `src/lib/extract.ts`                                                 | `Source`, `prepare`, `content`, `extract`, `classify`, `reasonOf`   |
| `cli/extract.ts`                                                     | `npm run extract`                                                   |
| `content/eval/documents/`                                            | 18 labeled documents and `expected.json`                            |
| `src/lib/extract-eval.ts`, `cli/extract-eval.ts`                     | `same`, `score`, the rows and totals; `npm run extract:eval`        |
| `src/lib/documents.ts`                                               | `toRequest`, `sniff`, `fileSource`, `ingest`, the `documents` table |
| `src/app/api/documents/`                                             | `POST /api/documents`: schemas, route, tests                        |
| `src/app/requests/new/actions.ts`                                    | `submitDocument`                                                    |
| `src/components/file-upload.tsx`                                     | `FileUpload` (recordings and documents)                             |
| `src/app/requests/[id]/documents-section.tsx`, `document-fields.tsx` | The Documents section, Check badges                                 |
| `docs/design/file-documents-as-requests.html`                        | The screens' design (also in Figma)                                 |
