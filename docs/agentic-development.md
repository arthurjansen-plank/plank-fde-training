# Agentic development

How we build WorkBot with 3 coding agents (Claude Code, Codex and OpenCode) without 3 sets of rules. Written on
Day 21 from what really happened, with the times measured.

## 1. One policy, in files

Every agent reads the same rules from the repository, never from a chat:

| What         | Claude Code                         | Codex                                    | OpenCode                                             |
| ------------ | ----------------------------------- | ---------------------------------------- | ---------------------------------------------------- |
| Instructions | `CLAUDE.md`, one line: `@AGENTS.md` | `AGENTS.md`, nested ones as it works     | `AGENTS.md`, nested ones from `instructions`         |
| Permissions  | `.claude/settings.json`             | `.codex/config.toml` (`workbot` profile) | `opencode.jsonc` (`permission`)                      |
| MCP servers  | `.mcp.json`                         | `.codex/config.toml` (`mcp_servers`)     | `opencode.jsonc` (`mcp`)                             |
| Skills       | `.claude/skills/<name>/SKILL.md`    | `.codex/config.toml` (`skills.config`)   | `.claude/skills`; `/name` from `.opencode/commands/` |

- **`AGENTS.md` is the source.** Each folder with its own rules (`src/`, `src/app/api/`, `content/knowledge/`,
  `site/`) has an `AGENTS.md` and a one-line `CLAUDE.md` beside it.
- **Keep the root `AGENTS.md` under 32 KB:** Codex reads no more. Ours was 34.5 KB, and Codex warned "Loaded only 32768 of 34562 bytes" and dropped the
  end; the module notes moved to `src/AGENTS.md` (the root is now 16 KB).
- **Every agent is denied the secrets:** reading or editing `.env`, `.env.local`, `.env.*.local`,
  `.env.production`, `.env.development`, `.env.test`, and `rm -rf`. `.env.example` stays open.
- **A test keeps the 3 in step:** `scripts/__tests__/agent-config.test.ts` (in `npm test`) fails when a server,
  a folder's `AGENTS.md` or a skill reaches one agent and not the others. On its first run it found that our
  Codex config wasn't valid TOML (#162): written by hand, checked by nobody until then.
- **A changed skill needs `npm run sync:commands`**, which writes OpenCode's commands from the skills.

## 2. The company brain

`brain/` holds what stays true from task to task: the product, 16 numbered decisions, the customer and the house
style. An agent reads `brain/README.md` first, then only the note its task needs, and cites it ("per D4"). Asked
why WorkBot has no sign-in, Claude Code answered from the brain alone and cited D4. A note unreviewed for 90 days
moves to `archive/`; decisions never do. `content/knowledge/` is different: the customer's documents, for WorkBot's
own assistant.

## 3. From issue to merged PR

1. **Issue** (`.github/ISSUE_TEMPLATE/task.yml`): a Goal and Acceptance criteria are required; Constraints,
   Related code and Session link are optional. Blank issues are off. The criteria are the brief an agent works from.
2. **Agent session:** interactive for work across several packages, headless for a brief that stands alone
   (`claude -p "<brief>"`, `opencode run "<brief>"`, `codex exec "<brief>"`), with tools limited to what the brief needs.
3. **Commit:** names the agent, its version, the model and the time (`Agent: OpenCode 1.19.6 · opencode/big-pickle · 234 s`).
4. **PR** (`.github/pull_request_template.md`): Brief (`Closes #<issue>`), Plan, Session (one row per agent: version,
   model, the cloud session's link or the local session's id) and Checks. `Closes #` closes the issue on merge.
5. **Review, then merge** through `/pr-loop`: a review agent, `npm run check`, CI, and the owner's approval.

## 4. The 3 tasks of Day 21

| Task                          | Agent                                                       | Time                                | What happened                                                                                                                                                                                         | Faster or clearer                                                                                                                                         |
| ----------------------------- | ----------------------------------------------------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Policy and brain (#156, #157) | Claude Code 2.1.352, interactive, claude-opus-5-5           | 10:06 and 7:41 from branch to merge | Split `AGENTS.md`, wrote the 3 configs and 16 decisions. A security review found 5 holes (e.g. `.env.production` readable); a fact-check found 5 claims the code didn't back. All fixed before merge. | Clearer: it moved files across 4 folders and checked its own claims. Slower: two review rounds were needed, and it wrote invalid TOML that nobody caught. |
| Templates (#161)              | Claude Code 2.1.352, headless (`claude -p`, no shell)       | 30 s, $0.42; 3:54 to merge          | Wrote the 3 files from the issue alone, followed `brain/style/writing.md`, and said what it couldn't check (it had no shell).                                                                         | Fastest: a closed brief, no conversation. The course gives this to Codex; Codex had no quota until 2027-01-02.                                            |
| Config test (#162)            | OpenCode 1.19.6, `opencode run`, opencode/big-pickle (free) | 234 s, $0; 10:30 to merge           | A working test on the first try, with a clear message for every failure. It failed, and was right: the Codex config was broken.                                                                       | Cheapest, and it found a real bug. Wordy: 245 lines, cut to 89 in review with a TOML parser.                                                              |

**Lesson:** the closed briefs ran alone in seconds or minutes; the open-ended work needed a person and a review.
Every agent's output was reviewed, and two of the three reviews changed the code.

## 5. Check that an agent loads the policy

| Agent       | Command (read-only)                                                                                        | Expect                                              |
| ----------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Claude Code | `claude -p "Which instruction files, MCP servers and skills do you have?" --allowedTools "Read,Glob,Grep"` | `CLAUDE.md` → `AGENTS.md` once, 5 servers, 6 skills |
| OpenCode    | `opencode debug config`, `opencode debug skill`, `opencode mcp list`                                       | The 5 instruction files, 5 servers, 6 skills        |
| Codex       | `codex mcp list`, then `codex sandbox -P workbot -C . -- cat .env.local`                                   | 5 servers, then "Operation not permitted"           |

Codex reads `.codex/config.toml` only in a trusted project: add
`[projects."<absolute path of the repository>"]` with `trust_level = "trusted"` to `~/.codex/config.toml`. Until
then `codex mcp list` says "No MCP servers configured yet".

## 6. Terminal and editor layout

- **Pane 1:** the interactive agent (Claude Code), on the ticket's branch.
- **Pane 2:** `npm run dev` and `npm run inngest`, left running; never `npm ci` under them.
- **Pane 3:** headless runs (`claude -p`, `opencode run`) and `gh pr checks --watch`.
- **Editor:** the diff of the branch (`git diff main...`), read before every commit an agent makes.
- **One ticket, one worktree** for parallel sessions: `git worktree add ../workbot-<ticket> -b feature-<name> main`.
