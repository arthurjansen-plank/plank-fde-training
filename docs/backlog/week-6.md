# Week 6: days 26 to 30

The WorkBot tickets of course days 26 to 30. The index and the rules are in [README.md](README.md).

### Day 26: architecture audit and 2 migrations (3 of 3 done)

| ID                                                                  | Title                                             | Status | Size  | Figma | PRs                                                                                                                                                                                                                             |
| ------------------------------------------------------------------- | ------------------------------------------------- | ------ | ----- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [WB-136](#wb-136-audit-workbot-against-the-architecture-principles) | Audit WorkBot against the architecture principles | Done   | split | none  | [#349](https://github.com/arthurjansen-plank/plank-fde-training/pull/349), [#358](https://github.com/arthurjansen-plank/plank-fde-training/pull/358)                                                                            |
| [WB-137](#wb-137-move-the-customer-into-configuration)              | Move the customer into configuration              | Done   | split | none  | [#351](https://github.com/arthurjansen-plank/plank-fde-training/pull/351), [#353](https://github.com/arthurjansen-plank/plank-fde-training/pull/353)                                                                            |
| [WB-138](#wb-138-decide-one-agent-or-several-by-an-eval)            | Decide one agent or several by an eval            | Done   | split | none  | [#352](https://github.com/arthurjansen-plank/plank-fde-training/pull/352), [#355](https://github.com/arthurjansen-plank/plank-fde-training/pull/355), [#357](https://github.com/arthurjansen-plank/plank-fde-training/pull/357) |

## WB-136: Audit WorkBot against the architecture principles

- **Status:** Done
- **Size:** split
- **Day:** 26
- **Type:** Improvement
- **Due:** 2026-12-23
- **Linear:** https://linear.app/demolinearjansen/issue/WB-136/audit-workbot-against-the-architecture-principles
- **Figma:** none
- **PRs:** [#349](https://github.com/arthurjansen-plank/plank-fde-training/pull/349), [#358](https://github.com/arthurjansen-plank/plank-fde-training/pull/358)

Draw WorkBot as it is, score it against the 7 principles with counted costs, and record what the 2 migrations changed and the principles that hold for Weeks 7 and 8.

### Acceptance criteria

- [x] The Mermaid diagram at the top of `docs/architecture.md` shows every deployable, engine, store, queue, layer and external dependency, including the configuration, the site and the MCP servers the coding CLIs use.
- [x] A score table has one row per principle, each with a counted cost ("nothing" included), and it names the 2 largest costs.
- [x] `docs/architecture.md` has the 2 migrations' before and after: lines, prompts, agents, score, cost and time.
- [x] D20 in `brain/architecture/decisions.md` and `brain/architecture/principles.md` (7 principles, a test for each, and the 4 questions).

### Sub-issues

- [x] **WB-139** Draw and score WorkBot against the principles · Size: M · [#349](https://github.com/arthurjansen-plank/plank-fde-training/pull/349)
  - [x] The diagram adds the configuration, the site and the MCP servers.
  - [x] The table counts the files a new customer touches, the files a new request field touches, and the files of the site's configuration.
  - [x] The 2 migrations picked are the 2 largest costs in the table.
- [x] **WB-146** Record the decisions and the principles · Size: M · [#358](https://github.com/arthurjansen-plank/plank-fde-training/pull/358)
  - [x] The audit section has before and after for both migrations, and the comparison's table with the commit it ran at.
  - [x] D20 gives the decision, the evidence, what was kept and its cost, and what reversing it takes.
  - [x] `brain/architecture/principles.md` has the 7 principles, a test for each, and the 4 questions; `brain/README.md` lists it.

**Notes:**

- WB-146 depends on WB-142 and WB-143.

## WB-137: Move the customer into configuration

- **Status:** Done
- **Size:** split
- **Day:** 26
- **Type:** Improvement
- **Due:** 2026-12-23
- **Linear:** https://linear.app/demolinearjansen/issue/WB-137/move-the-customer-into-configuration
- **Figma:** none
- **PRs:** [#351](https://github.com/arthurjansen-plank/plank-fde-training/pull/351), [#353](https://github.com/arthurjansen-plank/plank-fde-training/pull/353)

Today 7 files name the company, so a second customer means editing all 7. What varies by customer moves into one parsed file that the code reads.

### Acceptance criteria

- [x] `grep -rn Fieldstone src cli` finds nothing outside tests and fixtures.
- [x] `npm run eval -- --task all --smoke --runs 1` scores within the noise of the last recorded run.
- [x] A test builds the system prompt for another customer and finds the new name, and not the old one.

### Sub-issues

- [x] **WB-140** Add content/customer.json and its schema · Size: M · [#351](https://github.com/arthurjansen-plank/plank-fde-training/pull/351)
  - [x] `content/customer.json` holds the company's name and what it is, the assistant's name, the teams with what is filed to each, the filing per document kind, and the knowledge sections customers may read.
  - [x] The Zod schema requires unique team ids matching `^[a-z]+$` and a team for every filing rule; tests reject a filing rule with no team and a duplicate team.
  - [x] It exports the parsed `customer` and `teamList`.
- [x] **WB-142** Read the customer from configuration everywhere · Size: M · [#353](https://github.com/arthurjansen-plank/plank-fde-training/pull/353)
  - [x] They read it instead: `systemPromptFor(customer)`, the triage descriptions, the request model's teams, `documents.ts`'s filing, voice, the explainer, the analyst, the researcher, `customerSections` and `eval-generate`.
  - [x] The prompt test for another customer passes; `npm run check` passes.

**Notes:**

- WB-142 depends on WB-140.

## WB-138: Decide one agent or several by an eval

- **Status:** Done
- **Size:** split
- **Day:** 26
- **Type:** Feature
- **Due:** 2026-12-23
- **Linear:** https://linear.app/demolinearjansen/issue/WB-138/decide-one-agent-or-several-by-an-eval
- **Figma:** none
- **PRs:** [#352](https://github.com/arthurjansen-plank/plank-fde-training/pull/352), [#355](https://github.com/arthurjansen-plank/plank-fde-training/pull/355), [#357](https://github.com/arthurjansen-plank/plank-fde-training/pull/357)

The research analyst hands its work to 2 specialist agents, and no eval ever asked for that. Measure it against one agent with the same tools, and keep the design that wins.

### Acceptance criteria

- [x] `npm run compare:agents` scores the golden answer cases on 3 designs (the analyst with its specialists, one agent on the large model, one agent on the small), each with score, dollars and seconds per question, and the detectable change.
- [x] A decision rule written before the run, applied to the table.
- [x] If one agent wins: `investigate` is one agent, its tests are 5 scripted cases, and the live test passes for under $0.30 on the small model.

### Sub-issues

- [x] **WB-141** Write the agent comparison script · Size: M · [#352](https://github.com/arthurjansen-plank/plank-fde-training/pull/352)
  - [x] `npm run compare:agents` prints score, dollars and seconds per question, the means, and 1.96·sd·√(2/n).
  - [x] Its pure parts (the table and the detectable change) are tested offline.
- [x] **WB-143** Run the comparison and apply the rule · Size: S · [#355](https://github.com/arthurjansen-plank/plank-fde-training/pull/355)
  - [x] The decision rule is written down before the run.
  - [x] The table, its commit and the chosen design are recorded.
- [x] **WB-144** Make investigate one agent · Size: M · [#357](https://github.com/arthurjansen-plank/plank-fde-training/pull/357)
  - [x] The log has no agent column, and the cost has no per-agent breakdown.
  - [x] The tests are 5 scripted cases: a search that saves and reports, the browser's fallback to the page's text, a retry after the browser fails midway, a private address refused, and the limits.
  - [x] The live test asks one question that needs the vendor onboarding policy and a public store page, and passes for under $0.30 on the small model.
- [x] **WB-145** Give each caller one research model · Size: S · [#357](https://github.com/arthurjansen-plank/plank-fde-training/pull/357)
  - [x] The routing table's research row is set to the winner, with the measurement as its reason.
  - [x] The comparison script is deleted in the same commit, and its table stays in `docs/architecture.md`.

**Notes:**

- WB-143 depends on WB-141, WB-144 on WB-143, WB-145 on WB-144.
- The course says `pnpm`; this project uses npm.
- If several agents win, WB-144 and WB-145 are cancelled, and D20 records why the delegation stays.
