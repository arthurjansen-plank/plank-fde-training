# Day 18: Durable workflows

> **Dec 16–17** · PRs [#143](https://github.com/arthurjansen-plank/plank-fde-training/pull/143)–[#145](https://github.com/arthurjansen-plank/plank-fde-training/pull/145) · Linear WB-78 to WB-81
>
> Day 17 read a document inside one web request: a crash or a deploy lost
> the work, and nobody could take a day to answer a question. Now
> [Inngest](https://www.inngest.com) runs it as a **durable workflow**: each
> step is saved, a run can wait 3 days for a person, and it goes on from the
> step it was on after a restart.
>
> On `/admin/inbox` you upload a batch, follow each document, and approve or
> reject the doubtful ones. Reminders go out every morning.

**Contents**

1. [The idea in one minute](#1-the-idea-in-one-minute)
2. [How it fits together](#2-how-it-fits-together)
3. [Step 1: the engine (WB-78)](#3-step-1-the-engine-wb-78)
4. [Step 2: the approval workflow (WB-79)](#4-step-2-the-approval-workflow-wb-79)
5. [Step 3: the inbox and the reminders (WB-80)](#5-step-3-the-inbox-and-the-reminders-wb-80)
6. [Step 4: production (WB-81)](#6-step-4-production-wb-81)
7. [What the reviews and the real runs found](#7-what-the-reviews-and-the-real-runs-found)
8. [How to run it and change it](#8-how-to-run-it-and-change-it)
9. [What we learned](#9-what-we-learned)
10. [Open](#10-open)
11. [File map](#11-file-map)

---

## 1. The idea in one minute

| Part          | What it does                                                  | Where                              | Ticket |
| ------------- | ------------------------------------------------------------- | ---------------------------------- | ------ |
| **Engine**    | Keeps each run's place, calls the app for the next step       | `/api/inngest`, `npm run inngest`  | WB-78  |
| **Approval**  | Reads a document, waits for a person when in doubt, files it  | `src/inngest/document-approval.ts` | WB-79  |
| **Inbox**     | Upload a batch, follow it, approve or reject, read the outbox | `/admin/inbox`                     | WB-80  |
| **Reminders** | Every morning: late reviews and old requests                  | `src/inngest/reminders.ts`         | WB-80  |
| **Cloud**     | The same engine for the deployed app                          | Inngest Cloud, on Vercel           | WB-81  |

Inngest never runs our code. It remembers where each run is and calls
`/api/inngest` for one step at a time, so nothing has to stay running while
a document waits.

---

## 2. How it fits together

```mermaid
flowchart LR
  U["/admin/inbox: upload"] -->|"document/received"| C["classify"]
  C --> E["extract"]
  E -->|"all sure"| F["file"]
  E -->|"doubtful"| A["ask-for-review"]
  A --> W["review: waits ≤ 3 days"]
  B["Approve or Reject"] -->|"document/reviewed"| W
  W -->|"approve"| F
  W -->|"reject"| R["reject"]
  W -->|"no answer"| X["expire"]
  F --> T["attach"] --> N["notify"]
  M["9:00 UTC, or the button"] --> L["reminders"] --> O[("outbox")]
  N --> O
```

---

## 3. Step 1: the engine (WB-78)

- **3 events**, each with a Zod schema: `document/received`,
  `document/reviewed` and `reminders/requested`. They carry ids and
  decisions, never a file.
- **Dev mode comes from `NODE_ENV`, not from a missing key.** The ticket's
  `isDev: !signingKey` would let a deploy that lost its key run any call
  unsigned.
- **A production build refuses every unsigned call**: 500 without a key, 401
  with one. That includes syncs, so no one can register another URL.

---

## 4. Step 2: the approval workflow (WB-79)

A step whose result wasn't recorded runs again, so **every write is safe to
repeat**:

- the request and its record take the inbox row's id, and a second insert
  returns the first;
- each message has a key;
- an event delivered twice finds the row past `received` and stops.

The wait starts together with the request for a review, so a fast answer is
never missed. A correction may only touch the fields in doubt.

---

## 5. Step 3: the inbox and the reminders (WB-80)

- **All or nothing:** one bad file, or an engine that doesn't answer, leaves
  no row behind.
- **The page follows a run** every 3 seconds, only while one is reading.
- **A row that waits shows the values that were read**, so a reviewer knows
  what they approve.
- **No uploader's id is shown.** It is the visitor's cookie: their identity.
- **One step per reminder**, so one that fails is the only one sent again.

Live in Chrome, on `next dev`, `npm run inngest` and the real model:

| Check                              | Result                                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------------------------ |
| 4 documents at once                | 3 Filed, 1 Needs review; the fastest batch in 5 s                                          |
| Approve                            | Filed about 1 s later                                                                      |
| Reject                             | Ended without a request                                                                    |
| Server killed during `extract`     | After the restart `classify` didn't run again; `extract` passed on its 2nd attempt, 4 of 4 |
| Reminders                          | 1 for a review made 30 hours old, 4 for old open requests                                  |
| A renamed program, 11 files, 11 MB | Refused, with the reason                                                                   |

---

## 6. Step 4: production (WB-81)

Inngest's Vercel integration set the two keys, and Inngest Cloud lists the
app's 3 functions. The first live upload then got **stuck at Received**:

```text
upload    ──▶ server copy A: saves the file in A's memory
Inngest   ──▶ server copy B: "what document?" → skipped
```

Without `DATABASE_URL`, each server copy on Vercel keeps its own in-memory
database, a gap open since Day 5. After the project's setup was changed and
redeployed, every page load showed the same rows and a filed request stayed.

| On the deployed app                         | Result                                                  |
| ------------------------------------------- | ------------------------------------------------------- |
| Unsigned `POST` and `PUT` to `/api/inngest` | 401                                                     |
| A filed request, and the inbox's rows       | Kept                                                    |
| Run the reminders now                       | Completed in Inngest Cloud in 0.9 s                     |
| A step that keeps failing                   | Retried, then the failure handler marked the row Failed |
| **A document read by the AI**               | **Not working:** the deployed app has no Anthropic key  |

The owner chose to leave the AI key out of the public site. So WB-81 is
closed with its second criterion **not met**: no document has reached Filed
or Needs review in production.

---

## 7. What the reviews and the real runs found

| Where          | Finding                                                     | Outcome                                        |
| -------------- | ----------------------------------------------------------- | ---------------------------------------------- |
| #143, security | Dev mode from a missing key fails open                      | Fixed: `!config.isProduction`                  |
| #143, security | An unsigned sync could register another URL                 | Fixed: `enableUnauthedSync: false`             |
| #144, Codex    | A repeated `file` step would file a second request (P1)     | Fixed: the request takes the row's id          |
| #144, bugs     | A review sent before the wait started was lost              | Fixed: both start together                     |
| #144, live     | A replayed event reopened a filed document                  | Fixed: `classify` checks the row is `received` |
| #145, security | A failed run's raw error showed on a public page            | Fixed: a fixed message                         |
| #145, speed    | A backlog of reviews could pass Inngest's 1,000 steps a run | Fixed: 100 at most                             |
| Production     | Each server copy had its own database                       | Fixed in the project's setup, not in the code  |

Codex ran out of quota during #144's third round (until 2027-01-02), so
**it didn't review #145**; the 3 review agents did.

Tests: **896**, up from 852 on Day 17.

---

## 8. How to run it and change it

```bash
npm run dev       # the app, on :3000
npm run inngest   # the engine, on :8288, with a dashboard of every run
```

- Open `/admin/inbox` and upload a few PDFs or images.
- The dev engine keeps its waits in memory: restarting **it** forgets the
  documents that wait. Restarting the app doesn't.
- **Tests:** `npm test -- inngest inbox`. Use a new `InngestTestEngine` per
  run: it keeps its step mocks.
- **A new workflow:** a function in `src/inngest/`, listed in
  `src/app/api/inngest/route.ts`, or it never runs.

---

## 9. What we learned

- **A step can run twice.** Give every write an id or a key before relying
  on retries.
- **Start waiting before you ask.** A fast answer can beat the wait.
- **A missing setting must fail closed.** A key that disappears should stop
  the app, not open it.
- **Kill the server to prove it's durable.** The trace showed which step ran
  again and which didn't.
- **Green health checks can lie.** `/api/health` said `database: ok` while
  each server copy had a different one.
- **Test on the deployed app.** Both production problems were invisible on
  one machine.

---

## 10. Open

- **AI in production:** `/admin/inbox` takes files there, but each ends as
  Failed until `ANTHROPIC_API_KEY` is set. The chat fails for the same reason.
- **No sign-in:** anyone who can open `/admin/inbox` can read it and approve.
- **`/api/health` should say when the database is in memory.**
- **Correcting a field on the page:** the workflow accepts corrections; the
  page only approves or rejects.
- **Vercel's limit on a request's size**, about 4.5 MB, is under the page's
  50 MB a batch.

---

## 11. File map

| File                                             | Role                                              |
| ------------------------------------------------ | ------------------------------------------------- |
| `src/inngest/client.ts`, `src/inngest/events.ts` | The client and the 3 events                       |
| `src/app/api/inngest/route.ts`                   | Where the engine calls the app                    |
| `src/inngest/document-approval.ts`               | The approval workflow                             |
| `src/inngest/reminders.ts`                       | The morning reminders                             |
| `src/lib/inbox.ts`, `src/lib/notify.ts`          | The documents on their way, and the outbox        |
| `src/app/admin/inbox/`                           | The page, its table, its outbox and its 3 actions |
