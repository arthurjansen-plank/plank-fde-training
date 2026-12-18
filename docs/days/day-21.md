# Day 21: One policy for 3 agents

> **Dec 18** · PRs [#156](https://github.com/arthurjansen-plank/plank-fde-training/pull/156)–[#163](https://github.com/arthurjansen-plank/plank-fde-training/pull/163) · Linear WB-89 to WB-93
>
> Claude Code, Codex and OpenCode now work from the same rules, servers and skills,
> written in the repository. A `brain/` folder holds what stays true from task to
> task, and each task went to a different agent, timed.

**Contents**

1. [What we built](#1-what-we-built)
2. [One policy (WB-89)](#2-one-policy-wb-89)
3. [The company brain (WB-90)](#3-the-company-brain-wb-90)
4. [Issues, PRs and 3 agents (WB-91 to WB-93)](#4-issues-prs-and-3-agents-wb-91-to-wb-93)
5. [Numbers](#5-numbers)
6. [What we learned](#6-what-we-learned)
7. [Open](#7-open)

---

## 1. What we built

| Ticket | What                                                                           | Agent                    | PR   |
| ------ | ------------------------------------------------------------------------------ | ------------------------ | ---- |
| WB-89  | One policy: `AGENTS.md` + `CLAUDE.md`, `.claude/`, `.codex/`, `opencode.jsonc` | Claude Code, interactive | #156 |
| WB-90  | [The company brain](../../brain/README.md): 5 notes, 16 decisions              | Claude Code, interactive | #157 |
| WB-91  | The task issue form and the PR template, with a Session section                | Claude Code, headless    | #161 |
| WB-92  | A test that the 3 configs stay in step                                         | OpenCode, free model     | #162 |
| WB-93  | [The agentic development guide](../agentic-development.md)                     | Claude Code, interactive | #163 |

---

## 2. One policy (WB-89)

- **`AGENTS.md` is the source.** Each folder with rules has an `AGENTS.md` and a
  one-line `CLAUDE.md` (`@AGENTS.md`), which Claude Code reads.
- **The root file was 34.5 KB; Codex reads 32 KB.** Codex warned and dropped the
  end. The module notes moved to `src/AGENTS.md`; the root is now 16 KB.
- **The same 5 MCP servers and 6 skills** in all 3 agents; `npm run sync:commands`
  writes OpenCode's commands from the skills.
- **Secrets denied to every agent:** reading or editing any `.env` file except
  `.env.example`, and `rm -rf`.

---

## 3. The company brain (WB-90)

`brain/README.md` is an index with a Reviewed date per note: the product, the
decisions (D1 to D16, each with why, cost and how to reverse it), Fieldstone
Supply, and the writing and code style. A note unreviewed for 90 days is archived;
decisions never are. Asked why WorkBot has no sign-in, Claude Code answered from
the brain alone and cited D4.

---

## 4. Issues, PRs and 3 agents (WB-91 to WB-93)

- **Issues:** a form with a required Goal and Acceptance criteria; blank issues off.
  The day's tasks became issues #158 to #160, closed by their PRs.
- **PRs:** Brief (`Closes #`), Plan, Session (one row per agent: version, model,
  link or id) and Checks.
- **The templates** were written by Claude Code headless (`claude -p`, no shell) in
  30 s for $0.42. The course gives this task to Codex, which had no quota until
  2027-01-02.
- **The config test** was written by OpenCode on a free model in 234 s. Its first
  run failed, rightly: the Codex config merged in #156 wasn't valid TOML.

---

## 5. Numbers

| What                              | Value                                     |
| --------------------------------- | ----------------------------------------- |
| PRs merged                        | 5 (#156, #157, #161, #162, #163)          |
| Branch to merge                   | 10:06, 7:41, 3:54, 10:30, 4:42            |
| Root `AGENTS.md`                  | 34,562 → about 16,000 bytes               |
| Security findings (#156)          | 6: 5 fixed, 1 declined with a reason      |
| Brain claims the code didn't back | 5, all fixed before merge                 |
| Config test                       | 245 lines from OpenCode → 89 after review |
| Tests                             | **993** (990 on Day 20, + 3)              |

Measured, not estimated: the times come from `npm run loop -- report` and the
agent runs.

---

## 6. What we learned

- **A config nobody checks is broken.** The Codex file looked right and wasn't
  TOML; only the test, parsing it whole, saw it.
- **A closed brief runs alone.** The templates took 30 s with no conversation;
  the open-ended policy work needed review rounds.
- **Check what an agent writes about the code.** 5 claims in the brain read well
  and were wrong.
- **Size limits are silent until they aren't.** Codex's 32 KB cut would have hidden
  the last rules of `AGENTS.md`.

---

## 7. Open

- **Codex is configured, not proven:** the project must be trusted in
  `~/.codex/config.toml`, then `codex mcp list` and
  `codex sandbox -P workbot -C . -- cat .env.local` run (guide, section 5).
- **OpenCode's own deny wasn't shown:** it refused `.env.local` by quoting
  `AGENTS.md`, not through its permission engine.
- **The GitHub MCP server fails** in all 3 agents: `GITHUB_PAT` is missing or
  malformed in the shell.
