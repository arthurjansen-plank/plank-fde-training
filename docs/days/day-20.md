# Day 20: The midpoint design

> **Dec 17** · PRs [#152](https://github.com/arthurjansen-plank/plank-fde-training/pull/152)–[#154](https://github.com/arthurjansen-plank/plank-fde-training/pull/154) · Linear WB-86 to WB-88
>
> No new features today. WorkBot now has a document that explains how it fits
> together, and the same parts became a design, a plan and a pitch for an online
> store that wants 80% of its support replies automated.

**Contents**

1. [What we wrote](#1-what-we-wrote)
2. [WorkBot's architecture (WB-86)](#2-workbots-architecture-wb-86)
3. [The support platform (WB-87)](#3-the-support-platform-wb-87)
4. [The plan and the pitch (WB-88)](#4-the-plan-and-the-pitch-wb-88)
5. [What the reviews found](#5-what-the-reviews-found)
6. [What we learned](#6-what-we-learned)
7. [Open](#7-open)

---

## 1. What we wrote

| Document                                         | For whom                                | Ticket       |
| ------------------------------------------------ | --------------------------------------- | ------------ |
| [`docs/architecture.md`](../architecture.md)     | The engineer who changes WorkBot next   | WB-86        |
| [`docs/design/brief-a.md`](../design/brief-a.md) | The store's founder and their engineers | WB-87, WB-88 |

---

## 2. WorkBot's architecture (WB-86)

One diagram, the agents and what ends each run, the data, the path of a chat
message and of a document, 6 tradeoffs, and what happens when each part fails.

- **WorkBot is a hybrid:** the chat is one agent with tools, the research analyst
  delegates to 2 specialists, and documents go through a fixed workflow.
- **The model provider has no fallback.** It is the largest gap after sign-in.
- **Tried, not assumed:** with the database unreachable, the chat still replied in
  0.9 s, without memory.

An agent given only this file answered the course's 4 questions correctly.

---

## 3. The support platform (WB-87)

The brief: 10,000 tickets a day, 80% of replies automated, quality held.

- **3 workflows** (resolve, escalate, learn) and **4 agents** (triage, resolver,
  actor, judge). Only the resolver chooses its own steps.
- **The AI proposes, code decides.** Refunds, the approval limit and the confidence
  bar are rules in code.
- **A kind of ticket earns automatic replies** with 300 drafts in a row and none
  wrong. A kind that is really wrong 1% of the time passes that only 4.9% of the time.

---

## 4. The plan and the pitch (WB-88)

5 features in 8 weeks; the first 3 are the first version. The pitch has 6 parts and
300 seconds, about 107 words a minute.

| Case                                         | AI cost a day |
| -------------------------------------------- | ------------- |
| As assumed: 20% hard tickets, 1 message each | $98           |
| 35% hard tickets                             | $163          |
| 2 messages a ticket                          | $196          |
| Both                                         | $326          |

The budget is $250, so the last case is over it, and the document says so. These are
estimates from assumed token counts, not measurements.

---

## 5. What the reviews found

Agents that read only the document, as the store's CTO and as its founder. The
code reviewers weren't run, because no code changed, and Codex had no quota.

| Where         | Finding                                                                  | Outcome                                     |
| ------------- | ------------------------------------------------------------------------ | ------------------------------------------- |
| #152          | Nobody could tell who the reviewers are, or what Postgres failing breaks | Clarified                                   |
| #153, round 1 | A customer's second message was dropped as a duplicate                   | Fixed: replies are keyed by message         |
| #153, round 1 | A stolen mailbox could redirect a parcel                                 | Fixed: an address change waits for a person |
| #153, round 2 | That fix let a second message refund the same return twice               | Fixed: actions are keyed by order line      |
| #154          | The plan needed more checking hours than it asked for                    | Fixed: the ask names them                   |
| #154          | "$440 with the large model" used different counts from the table         | Fixed: about $290                           |

The last fixes in #153 and #154 weren't reviewed again.

Tests: **990**, the same as Day 19.

---

## 6. What we learned

- **Give the document to someone who has nothing else.** It finds the gaps that the
  author fills in without noticing.
- **A fix needs a review too.** The worst finding of round 2 came from round 1's fix.
- **Say what code can't promise.** "Always goes to a person" is false when a model
  decides what the message is about.
- **Compute the claim.** The $440 sounded right until it was counted like the table.
- **80% is a goal, not a date.** With the assumed split, simple tickets alone end
  under it.

---

## 7. Open

- **The pitch hasn't been given aloud.** Its time comes from a word count.
- **The design is paper.** Its split of tickets, token counts and limits need the
  store's real tickets.
- **WorkBot's gaps,** in the order to add them: sign-in, a fallback chain, a circuit
  breaker, a shared rate limit, transcripts, a response cache.
- **Day 40** reads both documents again.
