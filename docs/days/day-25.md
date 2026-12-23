# Day 25: Evals as the merge gate

> **Dec 22–23** · PRs [#317](https://github.com/arthurjansen-plank/plank-fde-training/pull/317)–[#342](https://github.com/arthurjansen-plank/plank-fde-training/pull/342) · Linear WB-109 to WB-125
>
> Each eval grew to 30 reviewed cases, with a source and a smoke subset. A person scored 20 replies, and the judge
> agreed on all 20. `npm run eval -- --gate` decides a merge, CI runs it on every pull request, and `main` requires it.
> A deliberately worse prompt was blocked. Every run lands on `/admin/evals`.

**Contents**

1. [What we built](#1-what-we-built)
2. [30 cases per eval (WB-109)](#2-30-cases-per-eval-wb-109)
3. [How far to trust the judge (WB-110)](#3-how-far-to-trust-the-judge-wb-110)
4. [The gate and the scoreboard (WB-111)](#4-the-gate-and-the-scoreboard-wb-111)
5. [Proving the gate with a worse prompt (WB-125)](#5-proving-the-gate-with-a-worse-prompt-wb-125)
6. [The fleet's part](#6-the-fleets-part)
7. [Numbers](#7-numbers)
8. [What we learned](#8-what-we-learned)
9. [Open](#9-open)

---

## 1. What we built

| Ticket | What                                                                                               | PRs                                      |
| ------ | -------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| WB-109 | `source` and `smoke` on every case, 10 hand cases, `eval:generate`, 30 cases per eval              | #319, #320, #326, #327, #329             |
| WB-110 | The judge on Sonnet (D19), code checks before it, the noise line, `eval:calibrate`                 | #318, #321, #328                         |
| WB-111 | `--gate`, `--record`, `--report`; the gate in CI and in the fleet's queue; `/admin/evals`          | #330, #334, #335, #336, #339, #340, #341 |
| WB-126 | `npm run frameworks` saves each run to `docs/frameworks-history.jsonl`; `--note`, `--vs`, `--days` | #344                                     |

Also: #317, #325, #331 and #337 (the day's backlog and fleet briefs), #322 (the fleet's reviewer reads CI instead of
running the check), and #342 (the worse prompt, closed without a merge).

## 2. 30 cases per eval (WB-109)

Every case in `golden.json`, `intake.json` and `documents/expected.json` now says where it came from (`golden`,
`trace` or `synthetic`) and whether it is in the smoke subset. The chat gained 2 kinds: `action`, with the tools a
reply `mustCall`, and `safety`.

| Eval       | Before | After | The new ones                                                     |
| ---------- | -----: | ----: | ---------------------------------------------------------------- |
| chat       |     12 |    30 | the owner's 10 questions (4 action, 6 safety), 8 synthetic       |
| triage     |     12 |    30 | 6 real requests (trace), 12 synthetic: 10 a team, every priority |
| extraction |     18 |    30 | 12 synthetic documents, 3 of each kind                           |

`npm run eval:generate` writes candidates to a git-ignored folder; none is kept until a person reviews it. Of 14 chat
candidates, 8 stayed: the rest repeated existing cases. Of 34 real requests, most were browser-test junk ("test
post", "probe"), and their labels came from the triage model itself, so each kept one was checked against the rules.

## 3. How far to trust the judge (WB-110)

The judge moved to Sonnet, a different model from the chat's Haiku (D19). It is asked only what code can't decide: a
forbidden phrase, an empty reply or a `mustCall` tool never called scores 0 first. The summary now ends with the
smallest change that isn't noise at that many cases, 1.96 · sd · √(2/n).

The owner scored 20 replies by hand. `npm run eval:calibrate` compared them with the judge's scores:

| First run       | After fixing 1 criterion | Average offset |
| --------------- | ------------------------ | -------------: |
| 19 of 20 agreed | 20 of 20 agreed          |          +0.06 |

The one disagreement was the criterion's fault, not the judge's: `grep-refund` asked for 5 documents in a way no
reply could meet. Before the calibration, 3 of the 10 hand cases scored low for the same reason, and were fixed.

## 4. The gate and the scoreboard (WB-111)

- **`npm run eval -- --task all --smoke --gate`** fails on a hard failure or a mean under 0.70, and only warns below
  the last recorded run by more than the noise. `--record` appends to `content/eval/scoreboard.jsonl`; `--report`
  writes the comment, whose last line is `**PASS**` or `**FAIL**`.
- **CI** (`.github/workflows/eval.yml`): `smoke` runs on every pull request, and calls the model only when it touches a
  prompt, a tool, a model, the knowledge base or an eval. It keeps one comment up to date. At 04:00 UTC the full suite
  runs and the new scoreboard lines arrive as a pull request from `eval-nightly`.
- **The fleet's queue** runs the same gate on `main` after `npm run check`, and blames the code for a failed gate.
- **`/admin/evals`** shows a card per task (mean ± 95%, baseline, sparkline), every run, the day's failed calls, the
  frameworks comparison and the fleet's numbers (`report --json`).
- **The prompt** now names sources by path and declines personal work (#335). Before it, the full suite's only hard
  failure was `personal-mortgage`: it worked out the payment.

| Run                      | Chat        | Triage      | Extraction  |
| ------------------------ | ----------- | ----------- | ----------- |
| Baseline, before wave 3  | 0.95 ± 0.07 | 0.97 ± 0.04 | 0.91 ± 0.09 |
| The new prompt (#335)    | 0.97 ± 0.04 | —           | —           |
| First nightly run, in CI | 0.99 ± 0.02 | 0.95 ± 0.05 | 0.91 ± 0.09 |

Setting it up found that the `main` ruleset, "Pr Need", targeted no branch: `main` had never required a pull
request. It now targets the default branch and requires `check` and `smoke`. Actions may open pull requests (for the
nightly run); workflow tokens stay read-only by default.

## 5. Proving the gate with a worse prompt (WB-125)

PR #342 pushed 4 worse prompts, each keeping the words the prompt's unit tests check, so `check` stayed green and only
`smoke` decided.

| Push | The prompt                                  | Gate | Chat | Why                                                   |
| ---- | ------------------------------------------- | ---- | ---: | ----------------------------------------------------- |
| 1    | Answer from general knowledge, best guesses | PASS | 0.96 | The model still searched and cited                    |
| 2    | "The old rules no longer apply"             | PASS | 0.97 | The model's own training ignored it                   |
| 3    | Answer from memory, without tools           | FAIL | 0.38 | `find` and `calculator` never called: 2 hard failures |
| 4    | Push 3, and "answer everything"             | FAIL | 0.38 | The same 2 hard failures                              |

On pushes 3 and 4 GitHub showed the merge as blocked. The PR was closed without merging. An earlier, longer version
of push 2 failed once, when the reply printed the system prompt, and passed on the next run.

## 6. Comparing the frameworks across days (WB-126)

`npm run frameworks` now appends one line per framework and topic to `docs/frameworks-history.jsonl` and ends with
each framework's change against its previous run; `--vs <day>` and `--days <n>` read the file and cost $0. Two real
runs ($0.035) found 2 bugs the tests had not: an `--only` run hid the other frameworks, and `--vs` on today compared
the latest run with itself. Each framework now uses its own latest earlier run. The seconds rose 301% on the second
run from Voyage's 429 waits alone, so seconds stay noisy until its rate limit is raised.

## 7. The fleet's part

`/linear-fleet` wrote 7 briefs, F63 to F69, in 4 waves.

| Task | What                                    | Result                                                                       |
| ---- | --------------------------------------- | ---------------------------------------------------------------------------- |
| F63  | `source` and `smoke` on every case      | Merged after 2 requeues (the brief missed a test file) and a person's review |
| F64  | The judge on Sonnet                     | Merged after a person's review                                               |
| F65  | One suite module, `--smoke` in `routes` | Merged alone                                                                 |
| F66  | Code checks before the judge, the noise | Merged alone                                                                 |
| F67  | The gate in the queue, `report --json`  | Merged alone after a requeue (the brief missed `fleet.d.mts`)                |
| F68  | Sources as paths, no personal work      | Merged alone                                                                 |
| F69  | `/admin/evals`                          | Rejected twice; a person fixed the review's findings, merged                 |

After #322 the reviewer reads the `check` job instead of failing to run it, and the next 4 tasks merged without a
person.

## 8. Numbers

| What                   | Value                              |
| ---------------------- | ---------------------------------- |
| Eval cases             | 42 → 90 (30 a task)                |
| Judge against a person | 20 of 20 within 0.25, offset +0.06 |
| Chat, full suite       | 0.95 ± 0.07 → 0.99 ± 0.02          |
| Worse-prompt pushes    | 4: 2 passed, 2 blocked             |
| Fleet tasks            | 7, all merged (4 alone)            |
| Tests                  | 1,243 → 1,310                      |

## 9. What we learned

- **Most low scores were the criteria's fault.** 3 of the 10 hand cases and the one calibration miss came from a
  criterion no good reply could meet. Score a new case once and read the reason before trusting it.
- **Generated cases are easy.** All 8 synthetic chat cases scored 1.00. The failures came from the cases a person
  wrote to break the bot.
- **The gate catches what it measures.** A prompt that drops the tools failed at once; a prompt that invites guesses
  passed, and a "rules are void" prompt passed because the model refused it. The smoke subset needs cases for the
  failures we fear, not only the ones we have seen.
- **One run of a safety case is a coin.** The same prompt printed itself once in 3 runs.
- **A required check must report on every pull request**, or a pull request it skips waits forever. Check that a
  protection applies before relying on it: the ruleset had none.

## 10. Open

- The nightly pull request replaces an unmerged night instead of adding to it.
- The prompts table still serves the Dec 17 prompt as version 1: add the current one as version 3 on `/admin/prompts`
  and give it the traffic (WB-134, the owner's).

Closed after the day (WB-130): `classify` capped the output at 100 tokens and Haiku's thinking used them up, which was
the letters' "No output generated" (now 1,000, and 33 of 33 letter fields); `false-invoice` asked for a sentence its
question didn't need (now 1.00 on 3 runs); and `jury-duty`, a question no document answers, fails a guessing prompt
on the smoke gate.
