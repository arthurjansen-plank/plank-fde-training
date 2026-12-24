# WorkBot backlog

A copy of the WorkBot tickets in Linear (team **WB**, project
**FDE-Project-Demo**), so a Claude Code session can read a ticket without
Linear access. Linear is the source of truth: when a ticket changes there,
update it here in the same pull request.

Each ticket is one `##` section, headed by its ID. Read one by its path:

- Link: `docs/backlog.md#wb-19-intake-form-requestsnew`
- Shell: `sed -n '/^## WB-19:/,/^## WB-/p' docs/backlog.md`

Sizes: **S** is under an hour, **M** is 2 to 4 hours, **L** is 6 hours or
more. A ticket with a
screen links its Figma frame, Figma's name for the design of one screen.

Our numbers differ from the course's reference run, because the Day 3
tickets were created last. Each ticket's notes name the course ticket it
matches.

### Day 1: the starting app (done before the backlog) (4 of 4 done)

| ID                                                                        | Title                                                       | Status | Size | Figma                                                                             | PRs                                                                                                                                          |
| ------------------------------------------------------------------------- | ----------------------------------------------------------- | ------ | ---- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| [WB-1](#wb-1-health-endpoint-apihealth)                                   | Health endpoint (/api/health)                               | Done   | S    | none                                                                              | [#1](https://github.com/arthurjansen-plank/plank-fde-training/pull/1)                                                                        |
| [WB-2](#wb-2-config-module-environment--short-commit)                     | Config module: environment + short commit                   | Done   | S    | none                                                                              | [#2](https://github.com/arthurjansen-plank/plank-fde-training/pull/2)                                                                        |
| [WB-3](#wb-3-landing-page)                                                | Landing page                                                | Done   | S    | [frame](https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj/WorkBot?node-id=4-2)  | [#3](https://github.com/arthurjansen-plank/plank-fde-training/pull/3)                                                                        |
| [WB-4](#wb-4-settings-page-with-environment-badge-and-vercel-deployments) | Settings page with environment badge and Vercel deployments | Done   | S    | [frame](https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj/WorkBot?node-id=4-23) | [#1](https://github.com/arthurjansen-plank/plank-fde-training/pull/1), [#4](https://github.com/arthurjansen-plank/plank-fde-training/pull/4) |

### Day 3: the request flow (7 of 7 done)

| ID                                                    | Title                                     | Status | Size | Figma                                                                               | PRs                                                                     |
| ----------------------------------------------------- | ----------------------------------------- | ------ | ---- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| [WB-17](#wb-17-request-data-model)                    | Request data model                        | Done   | S    | none                                                                                | [#30](https://github.com/arthurjansen-plank/plank-fde-training/pull/30) |
| [WB-18](#wb-18-requests-api-get-and-post-apirequests) | Requests API (GET and POST /api/requests) | Done   | M    | none                                                                                | [#31](https://github.com/arthurjansen-plank/plank-fde-training/pull/31) |
| [WB-19](#wb-19-intake-form-requestsnew)               | Intake form (/requests/new)               | Done   | M    | [frame](https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj/WorkBot?node-id=10-110) | [#33](https://github.com/arthurjansen-plank/plank-fde-training/pull/33) |
| [WB-20](#wb-20-requests-list-requests)                | Requests list (/requests)                 | Done   | S    | [frame](https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj/WorkBot?node-id=10-2)   | [#32](https://github.com/arthurjansen-plank/plank-fde-training/pull/32) |
| [WB-21](#wb-21-admin-overview-admin)                  | Admin overview (/admin)                   | Done   | S    | [frame](https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj/WorkBot?node-id=10-167) | [#36](https://github.com/arthurjansen-plank/plank-fde-training/pull/36) |
| [WB-22](#wb-22-admin-shell-with-side-navigation)      | Admin shell with side navigation          | Done   | S    | [frame](https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj/WorkBot?node-id=10-167) | [#34](https://github.com/arthurjansen-plank/plank-fde-training/pull/34) |
| [WB-23](#wb-23-move-settings-to-adminsettings)        | Move settings to /admin/settings          | Done   | S    | [frame](https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj/WorkBot?node-id=4-23)   | [#35](https://github.com/arthurjansen-plank/plank-fde-training/pull/35) |

### Day 4: parallel sessions (8 of 8 done)

| ID                                                        | Title                                     | Status | Size | Figma | PRs                                                                     |
| --------------------------------------------------------- | ----------------------------------------- | ------ | ---- | ----- | ----------------------------------------------------------------------- |
| [WB-5](#wb-5-request-detail-page-requestsid)              | Request detail page (/requests/<id>)      | Done   | M    | none  | [#38](https://github.com/arthurjansen-plank/plank-fde-training/pull/38) |
| [WB-6](#wb-6-change-a-requests-status-from-its-page)      | Change a request's status from its page   | Done   | M    | none  | [#41](https://github.com/arthurjansen-plank/plank-fde-training/pull/41) |
| [WB-7](#wb-7-filter-requests-by-team-and-status)          | Filter requests by team and status        | Done   | S    | none  | [#39](https://github.com/arthurjansen-plank/plank-fde-training/pull/39) |
| [WB-8](#wb-8-company-policies-as-markdown)                | Company policies as Markdown              | Done   | M    | none  | [#40](https://github.com/arthurjansen-plank/plank-fde-training/pull/40) |
| [WB-9](#wb-9-folder-level-claudemd-files)                 | Folder-level CLAUDE.md files              | Done   | S    | none  | [#42](https://github.com/arthurjansen-plank/plank-fde-training/pull/42) |
| [WB-10](#wb-10-public-site-as-a-second-app-site)          | Public site as a second app (site/)       | Done   | M    | none  | [#46](https://github.com/arthurjansen-plank/plank-fde-training/pull/46) |
| [WB-11](#wb-11-measure-parallel-vs-sequential-throughput) | Measure parallel vs sequential throughput | Done   | S    | none  |                                                                         |
| [WB-24](#wb-24-set-up-worktrees-and-ghostty-splits)       | Set up worktrees and Ghostty splits       | Done   | S    | none  |                                                                         |

### Day 5: Postgres, MCP servers and analytics (7 of 7 done)

| ID                                                                 | Title                                               | Status | Size | Figma | PRs                                                                                                                                              |
| ------------------------------------------------------------------ | --------------------------------------------------- | ------ | ---- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| [WB-12](#wb-12-store-requests-in-postgres)                         | Store requests in Postgres                          | Done   | M    | none  | [#49](https://github.com/arthurjansen-plank/plank-fde-training/pull/49)                                                                          |
| [WB-13](#wb-13-health-check-reports-the-database-plus-error-pages) | Health check reports the database, plus error pages | Done   | S    | none  | [#50](https://github.com/arthurjansen-plank/plank-fde-training/pull/50)                                                                          |
| [WB-25](#wb-25-health-page-and-a-terminal-health-command)          | Health page and a terminal health command           | Done   | S    | none  | [#51](https://github.com/arthurjansen-plank/plank-fde-training/pull/51)                                                                          |
| [WB-14](#wb-14-read-only-database-mcp-server)                      | Read-only database MCP server                       | Done   | M    | none  | [#52](https://github.com/arthurjansen-plank/plank-fde-training/pull/52)                                                                          |
| [WB-15](#wb-15-track-the-intake-funnel-with-posthog)               | Track the intake funnel with PostHog                | Done   | M    | none  | [#53](https://github.com/arthurjansen-plank/plank-fde-training/pull/53)                                                                          |
| [WB-26](#wb-26-edit-a-request)                                     | Edit a request                                      | Done   | S    | none  | [#54](https://github.com/arthurjansen-plank/plank-fde-training/pull/54)                                                                          |
| [WB-16](#wb-16-posthog-mcp-server)                                 | PostHog MCP server                                  | Done   | M    | none  | [#55](https://github.com/arthurjansen-plank/plank-fde-training/pull/55), [#56](https://github.com/arthurjansen-plank/plank-fde-training/pull/56) |

### Day 6: model providers and a terminal chat (4 of 4 done)

| ID                                                                     | Title                                                  | Status | Size | Figma | PRs                                                                     |
| ---------------------------------------------------------------------- | ------------------------------------------------------ | ------ | ---- | ----- | ----------------------------------------------------------------------- |
| [WB-27](#wb-27-put-anthropic-and-openai-behind-one-provider-interface) | Put Anthropic and OpenAI behind one provider interface | Done   | M    | none  | [#60](https://github.com/arthurjansen-plank/plank-fde-training/pull/60) |
| [WB-28](#wb-28-write-workbots-system-prompt)                           | Write WorkBot's system prompt                          | Done   | S    | none  | [#61](https://github.com/arthurjansen-plank/plank-fde-training/pull/61) |
| [WB-29](#wb-29-add-a-terminal-chat-with-model-system-and-cost)         | Add a terminal chat with /model, /system and /cost     | Done   | M    | none  | [#64](https://github.com/arthurjansen-plank/plank-fde-training/pull/64) |
| [WB-30](#wb-30-add-a-live-test-suite-on-the-real-api)                  | Add a live test suite on the real API                  | Done   | S    | none  | [#65](https://github.com/arthurjansen-plank/plank-fde-training/pull/65) |

### Day 7: tools and a research chain (4 of 4 done)

| ID                                                                   | Title                                                | Status | Size | Figma | PRs                                                                     |
| -------------------------------------------------------------------- | ---------------------------------------------------- | ------ | ---- | ----- | ----------------------------------------------------------------------- |
| [WB-31](#wb-31-add-a-tool-registry-with-calculator-and-save_note)    | Add a tool registry with calculator and save_note    | Done   | M    | none  | [#66](https://github.com/arthurjansen-plank/plank-fde-training/pull/66) |
| [WB-32](#wb-32-add-read_url-and-web_search-tools-with-safe-fetching) | Add read_url and web_search tools with safe fetching | Done   | M    | none  | [#67](https://github.com/arthurjansen-plank/plank-fde-training/pull/67) |
| [WB-33](#wb-33-run-tools-in-a-loop-on-anthropic-and-openai)          | Run tools in a loop on Anthropic and OpenAI          | Done   | L    | none  | [#68](https://github.com/arthurjansen-plank/plank-fde-training/pull/68) |
| [WB-34](#wb-34-add-a-research-chain-that-cites-company-policies)     | Add a /research chain that cites company policies    | Done   | L    | none  | [#69](https://github.com/arthurjansen-plank/plank-fde-training/pull/69) |

### Day 8: the web chat (6 of 6 done)

| ID                                                                 | Title                                              | Status | Size | Figma                                                        | PRs                                                                     |
| ------------------------------------------------------------------ | -------------------------------------------------- | ------ | ---- | ------------------------------------------------------------ | ----------------------------------------------------------------------- |
| [WB-35](#wb-35-stream-the-web-chat-from-apichat-on-the-ai-sdk)     | Stream the web chat from /api/chat on the AI SDK   | Done   | L    | none                                                         | [#73](https://github.com/arthurjansen-plank/plank-fde-training/pull/73) |
| [WB-36](#wb-36-build-the-chat-window-with-markdown-and-tool-calls) | Build the chat window with Markdown and tool calls | Done   | L    | [HTML](design/chat-window-with-markdown-and-tool-calls.html) | [#74](https://github.com/arthurjansen-plank/plank-fde-training/pull/74) |
| [WB-37](#wb-37-keep-chat-conversations-in-localstorage)            | Keep chat conversations in localStorage            | Done   | M    | [HTML](design/keep-chat-conversations-in-localstorage.html)  | [#75](https://github.com/arthurjansen-plank/plank-fde-training/pull/75) |
| [WB-38](#wb-38-add-the-assistant-to-the-admin-console)             | Add the assistant to the admin console             | Done   | S    | [HTML](design/add-the-assistant-to-the-admin-console.html)   | [#76](https://github.com/arthurjansen-plank/plank-fde-training/pull/76) |
| [WB-39](#wb-39-deploy-the-web-chat-and-verify-it-on-vercel)        | Deploy the web chat and verify it on Vercel        | Done   | S    | none                                                         | [#78](https://github.com/arthurjansen-plank/plank-fde-training/pull/78) |
| [WB-40](#wb-40-limit-how-much-the-public-web-chat-can-spend)       | Limit how much the public web chat can spend       | Done   | M    | none                                                         | [#77](https://github.com/arthurjansen-plank/plank-fde-training/pull/77) |

### Day 9: generative UI (4 of 4 done)

| ID                                                                  | Title                                                | Status | Size | Figma                                                                   | PRs                                                                     |
| ------------------------------------------------------------------- | ---------------------------------------------------- | ------ | ---- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| [WB-42](#wb-42-define-the-json-render-component-catalog)            | Define the json-render component catalog             | Done   | M    | none                                                                    | [#82](https://github.com/arthurjansen-plank/plank-fde-training/pull/82) |
| [WB-43](#wb-43-stream-a-generated-page-from-apigenerate)            | Stream a generated page from /api/generate           | Done   | M    | none                                                                    | [#83](https://github.com/arthurjansen-plank/plank-fde-training/pull/83) |
| [WB-44](#wb-44-render-generated-pages-as-they-stream-on-dashboards) | Render generated pages as they stream on /dashboards | Done   | L    | [HTML](design/render-generated-pages-as-they-stream-on-dashboards.html) | [#84](https://github.com/arthurjansen-plank/plank-fde-training/pull/84) |
| [WB-45](#wb-45-edit-generated-pages-and-file-requests-from-forms)   | Edit generated pages and file requests from forms    | Done   | M    | [HTML](design/edit-generated-pages-and-file-requests-from-forms.html)   | [#85](https://github.com/arthurjansen-plank/plank-fde-training/pull/85) |

### Day 10: memory and context (4 of 4 done)

| ID                                                                     | Title                                                   | Status | Size | Figma                                                    | PRs                                                                     |
| ---------------------------------------------------------------------- | ------------------------------------------------------- | ------ | ---- | -------------------------------------------------------- | ----------------------------------------------------------------------- |
| [WB-46](#wb-46-know-who-is-asking-through-one-visitorid-helper)        | Know who is asking through one visitorId() helper       | Done   | S    | none                                                     | [#90](https://github.com/arthurjansen-plank/plank-fde-training/pull/90) |
| [WB-47](#wb-47-remember-each-visitors-facts-across-chat-conversations) | Remember each visitor's facts across chat conversations | Done   | L    | none                                                     | [#91](https://github.com/arthurjansen-plank/plank-fde-training/pull/91) |
| [WB-48](#wb-48-add-a-settings-page-to-view-and-forget-memories)        | Add a /settings page to view and forget memories        | Done   | M    | [HTML](design/view-and-forget-memories-on-settings.html) | [#92](https://github.com/arthurjansen-plank/plank-fde-training/pull/92) |
| [WB-49](#wb-49-fit-long-chat-histories-to-a-token-budget)              | Fit long chat histories to a token budget               | Done   | M    | none                                                     | [#93](https://github.com/arthurjansen-plank/plank-fde-training/pull/93) |

### Day 11: the investigation agent (4 of 4 done)

| ID                                                                    | Title                                                  | Status | Size | Figma | PRs                                                                     |
| --------------------------------------------------------------------- | ------------------------------------------------------ | ------ | ---- | ----- | ----------------------------------------------------------------------- |
| [WB-50](#wb-50-build-a-react-agent-loop-in-srclibagentts)             | Build a ReAct agent loop in src/lib/agent.ts           | Done   | M    | none  | [#96](https://github.com/arthurjansen-plank/plank-fde-training/pull/96) |
| [WB-51](#wb-51-stop-agent-runs-at-a-step-dollar-and-time-limit)       | Stop agent runs at a step, dollar and time limit       | Done   | M    | none  | [#97](https://github.com/arthurjansen-plank/plank-fde-training/pull/97) |
| [WB-52](#wb-52-add-an-investigation-agent-over-the-knowledge-base)    | Add an investigation agent over the knowledge base     | Done   | M    | none  | [#98](https://github.com/arthurjansen-plank/plank-fde-training/pull/98) |
| [WB-53](#wb-53-run-investigations-from-the-terminal-with-investigate) | Run investigations from the terminal with /investigate | Done   | S    | none  | [#99](https://github.com/arthurjansen-plank/plank-fde-training/pull/99) |

### Day 12: the first workflows (4 of 4 done)

| ID                                                                 | Title                                               | Status | Size | Figma | PRs                                                                       |
| ------------------------------------------------------------------ | --------------------------------------------------- | ------ | ---- | ----- | ------------------------------------------------------------------------- |
| [WB-54](#wb-54-share-the-knowledge-base-tools-in-their-own-module) | Share the knowledge base tools in their own module  | Done   | S    | none  | [#102](https://github.com/arthurjansen-plank/plank-fde-training/pull/102) |
| [WB-55](#wb-55-triage-messages-into-requests-with-post-apiintake)  | Triage messages into requests with POST /api/intake | Done   | M    | none  | [#104](https://github.com/arthurjansen-plank/plank-fde-training/pull/104) |
| [WB-56](#wb-56-build-a-reply-pipeline-on-the-claude-agent-sdk)     | Build a reply pipeline on the Claude Agent SDK      | Done   | L    | none  | [#105](https://github.com/arthurjansen-plank/plank-fde-training/pull/105) |
| [WB-57](#wb-57-run-the-reply-pipeline-with-npm-run-explain)        | Run the reply pipeline with npm run explain         | Done   | M    | none  | [#106](https://github.com/arthurjansen-plank/plank-fde-training/pull/106) |

### Day 13: agentic retrieval (4 of 4 done)

| ID                                                                     | Title                                                  | Status | Size | Figma | PRs                                                                                                                                                  |
| ---------------------------------------------------------------------- | ------------------------------------------------------ | ------ | ---- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| [WB-58](#wb-58-write-a-52-document-knowledge-base-in-5-sections)       | Write a 52-document knowledge base in 5 sections       | Done   | L    | none  | [#108](https://github.com/arthurjansen-plank/plank-fde-training/pull/108)                                                                            |
| [WB-59](#wb-59-index-the-knowledge-base-for-word-and-vector-search)    | Index the knowledge base for word and vector search    | Done   | M    | none  | [#109](https://github.com/arthurjansen-plank/plank-fde-training/pull/109), [#110](https://github.com/arthurjansen-plank/plank-fde-training/pull/110) |
| [WB-60](#wb-60-give-agents-and-the-chat-filesystem-tools-by-section)   | Give agents and the chat filesystem tools by section   | Done   | M    | none  | [#111](https://github.com/arthurjansen-plank/plank-fde-training/pull/111), [#112](https://github.com/arthurjansen-plank/plank-fde-training/pull/112) |
| [WB-61](#wb-61-compare-top-5-retrieval-with-the-agent-on-10-questions) | Compare top-5 retrieval with the agent on 10 questions | Done   | M    | none  | [#113](https://github.com/arthurjansen-plank/plank-fde-training/pull/113), [#114](https://github.com/arthurjansen-plank/plank-fde-training/pull/114) |

### Day 14: web scraping and browser agents (4 of 4 done)

| ID                                                                       | Title                                                    | Status | Size | Figma | PRs                                                                                                                                                  |
| ------------------------------------------------------------------------ | -------------------------------------------------------- | ------ | ---- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| [WB-62](#wb-62-scrape-structured-records-from-web-pages-with-a-schema)   | Scrape structured records from web pages with a schema   | Done   | M    | none  | [#116](https://github.com/arthurjansen-plank/plank-fde-training/pull/116)                                                                            |
| [WB-63](#wb-63-drive-a-headless-chrome-that-stays-in-bounds)             | Drive a headless Chrome that stays in bounds             | Done   | M    | none  | [#118](https://github.com/arthurjansen-plank/plank-fde-training/pull/118)                                                                            |
| [WB-64](#wb-64-try-the-scraper-on-real-pages)                            | Try the scraper on real pages                            | Done   | S    | none  | [#117](https://github.com/arthurjansen-plank/plank-fde-training/pull/117), [#120](https://github.com/arthurjansen-plank/plank-fde-training/pull/120) |
| [WB-65](#wb-65-run-a-browser-agent-from-screenshots-with-npm-run-browse) | Run a browser agent from screenshots with npm run browse | Done   | L    | none  | [#119](https://github.com/arthurjansen-plank/plank-fde-training/pull/119)                                                                            |

### Day 15: the research analyst (4 of 4 done)

| ID                                                                          | Title                                                       | Status | Size | Figma                                                                            | PRs                                                                       |
| --------------------------------------------------------------------------- | ----------------------------------------------------------- | ------ | ---- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| [WB-66](#wb-66-investigate-with-an-analyst-that-delegates-to-2-specialists) | Investigate with an analyst that delegates to 2 specialists | Done   | L    | none                                                                             | [#123](https://github.com/arthurjansen-plank/plank-fde-training/pull/123) |
| [WB-67](#wb-67-fall-back-to-the-pages-text-when-the-browser-fails)          | Fall back to the page's text when the browser fails         | Done   | M    | none                                                                             | [#124](https://github.com/arthurjansen-plank/plank-fde-training/pull/124) |
| [WB-68](#wb-68-log-each-agents-steps-and-split-the-cost-by-agent)           | Log each agent's steps and split the cost by agent          | Done   | M    | none                                                                             | [#125](https://github.com/arthurjansen-plank/plank-fde-training/pull/125) |
| [WB-69](#wb-69-file-the-investigation-report-on-the-request)                | File the investigation report on the request                | Done   | M    | [link](https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj/WorkBot?node-id=71-2) | [#126](https://github.com/arthurjansen-plank/plank-fde-training/pull/126) |

### Day 16: voice line and video (4 of 4 done)

| ID                                                              | Title                                            | Status | Size | Figma                                                                            | PRs                                                                       |
| --------------------------------------------------------------- | ------------------------------------------------ | ------ | ---- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| [WB-70](#wb-70-model-the-voice-call-as-a-state-machine)         | Model the voice call as a state machine          | Done   | S    | none                                                                             | [#129](https://github.com/arthurjansen-plank/plank-fde-training/pull/129) |
| [WB-71](#wb-71-add-a-voice-line-that-files-the-callers-request) | Add a voice line that files the caller's request | Done   | L    | [link](https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj/WorkBot?node-id=72-2) | [#130](https://github.com/arthurjansen-plank/plank-fde-training/pull/130) |
| [WB-72](#wb-72-read-a-video-recording-into-a-timeline)          | Read a video recording into a timeline           | Done   | M    | none                                                                             | [#131](https://github.com/arthurjansen-plank/plank-fde-training/pull/131) |
| [WB-73](#wb-73-attach-recordings-to-a-request)                  | Attach recordings to a request                   | Done   | M    | [link](https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj/WorkBot?node-id=73-2) | [#132](https://github.com/arthurjansen-plank/plank-fde-training/pull/132) |

### Day 17: document extraction (4 of 4 done)

| ID                                                               | Title                                            | Status | Size | Figma                                                                            | PRs                                                                       |
| ---------------------------------------------------------------- | ------------------------------------------------ | ------ | ---- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| [WB-74](#wb-74-define-the-4-document-schemas)                    | Define the 4 document schemas                    | Done   | S    | none                                                                             | [#136](https://github.com/arthurjansen-plank/plank-fde-training/pull/136) |
| [WB-75](#wb-75-extract-a-typed-record-with-validation-and-retry) | Extract a typed record with validation and retry | Done   | L    | none                                                                             | [#137](https://github.com/arthurjansen-plank/plank-fde-training/pull/137) |
| [WB-76](#wb-76-measure-extraction-on-18-labeled-documents)       | Measure extraction on 18 labeled documents       | Done   | M    | none                                                                             | [#138](https://github.com/arthurjansen-plank/plank-fde-training/pull/138) |
| [WB-77](#wb-77-file-documents-as-requests)                       | File documents as requests                       | Done   | L    | [link](https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj/WorkBot?node-id=74-2) | [#139](https://github.com/arthurjansen-plank/plank-fde-training/pull/139) |

### Day 18: durable workflows (4 of 4 done)

| ID                                                                | Title                                             | Status | Size | Figma                                                                            | PRs                                                                       |
| ----------------------------------------------------------------- | ------------------------------------------------- | ------ | ---- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| [WB-78](#wb-78-connect-workbot-to-the-inngest-workflow-engine)    | Connect WorkBot to the Inngest workflow engine    | Done   | M    | none                                                                             | [#143](https://github.com/arthurjansen-plank/plank-fde-training/pull/143) |
| [WB-79](#wb-79-run-documents-through-a-durable-approval-workflow) | Run documents through a durable approval workflow | Done   | L    | none                                                                             | [#144](https://github.com/arthurjansen-plank/plank-fde-training/pull/144) |
| [WB-80](#wb-80-add-the-document-inbox-with-review-and-reminders)  | Add the document inbox with review and reminders  | Done   | L    | [link](https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj/WorkBot?node-id=75-2) | [#145](https://github.com/arthurjansen-plank/plank-fde-training/pull/145) |
| [WB-81](#wb-81-deploy-the-workflows-on-vercel-with-inngest-cloud) | Deploy the workflows on Vercel with Inngest Cloud | Done   | S    | none                                                                             |                                                                           |

### Day 19: production-ready (4 of 4 done)

| ID                                                                | Title                                              | Status | Size | Figma                                                 | PRs                                                                       |
| ----------------------------------------------------------------- | -------------------------------------------------- | ------ | ---- | ----------------------------------------------------- | ------------------------------------------------------------------------- |
| [WB-82](#wb-82-trace-every-model-call-with-its-cost)              | Trace every model call with its cost               | Done   | L    | [traces-dashboard.html](design/traces-dashboard.html) | [#147](https://github.com/arthurjansen-plank/plank-fde-training/pull/147) |
| [WB-83](#wb-83-version-the-system-prompt-and-split-its-traffic)   | Version the system prompt and split its traffic    | Done   | M    | [prompt-versions.html](design/prompt-versions.html)   | [#148](https://github.com/arthurjansen-plank/plank-fde-training/pull/148) |
| [WB-84](#wb-84-score-the-assistant-on-12-golden-cases)            | Score the assistant on 12 golden cases             | Done   | L    | none                                                  | [#149](https://github.com/arthurjansen-plank/plank-fde-training/pull/149) |
| [WB-85](#wb-85-add-alerts-a-chat-rate-limit-and-the-deploy-guide) | Add alerts, a chat rate limit and the deploy guide | Done   | M    | none                                                  | [#150](https://github.com/arthurjansen-plank/plank-fde-training/pull/150) |

### Day 20: the midpoint design (3 of 3 done)

| ID                                                               | Title                                            | Status | Size | Figma | PRs                                                                       |
| ---------------------------------------------------------------- | ------------------------------------------------ | ------ | ---- | ----- | ------------------------------------------------------------------------- |
| [WB-86](#wb-86-write-workbots-architecture-document)             | Write WorkBot's architecture document            | Done   | M    | none  | [#152](https://github.com/arthurjansen-plank/plank-fde-training/pull/152) |
| [WB-87](#wb-87-design-the-support-platform-for-brief-a)          | Design the support platform for Brief A          | Done   | M    | none  | [#153](https://github.com/arthurjansen-plank/plank-fde-training/pull/153) |
| [WB-88](#wb-88-write-the-feature-plan-and-the-pitch-for-brief-a) | Write the feature plan and the pitch for Brief A | Done   | M    | none  | [#154](https://github.com/arthurjansen-plank/plank-fde-training/pull/154) |

### Day 21: one policy for 3 agents (5 of 5 done)

| ID                                                                           | Title                                                         | Status | Size | Figma | PRs                                                                       |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------- | ------ | ---- | ----- | ------------------------------------------------------------------------- |
| [WB-89](#wb-89-share-one-agent-policy-across-claude-code-codex-and-opencode) | Share one agent policy across Claude Code, Codex and OpenCode | Done   | M    | none  | [#156](https://github.com/arthurjansen-plank/plank-fde-training/pull/156) |
| [WB-90](#wb-90-write-the-company-brain)                                      | Write the company brain                                       | Done   | M    | none  | [#157](https://github.com/arthurjansen-plank/plank-fde-training/pull/157) |
| [WB-91](#wb-91-add-issue-and-pr-templates-with-a-session-link)               | Add issue and PR templates with a session link                | Done   | S    | none  | [#161](https://github.com/arthurjansen-plank/plank-fde-training/pull/161) |
| [WB-92](#wb-92-check-that-the-3-agents-configs-stay-in-step)                 | Check that the 3 agents' configs stay in step                 | Done   | S    | none  | [#162](https://github.com/arthurjansen-plank/plank-fde-training/pull/162) |
| [WB-93](#wb-93-write-the-agentic-development-guide)                          | Write the agentic development guide                           | Done   | S    | none  | [#163](https://github.com/arthurjansen-plank/plank-fde-training/pull/163) |

### Day 22: a fleet of coding agents (5 of 5 done)

| ID                                                                   | Title                                                 | Status | Size | Figma | PRs                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------------------------------------------------------- | ----------------------------------------------------- | ------ | ---- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [WB-94](#wb-94-specify-50-fleet-tasks-and-file-them-as-issues)       | Specify 50 fleet tasks and file them as issues        | Done   | L    | none  | [#219](https://github.com/arthurjansen-plank/plank-fde-training/pull/219)                                                                                                                                                                                                                                                                                                             |
| [WB-95](#wb-95-add-a-brief-reviewer-and-a-verdict-line-to-pr-review) | Add a brief reviewer and a verdict line to /pr-review | Done   | M    | none  | [#220](https://github.com/arthurjansen-plank/plank-fde-training/pull/220)                                                                                                                                                                                                                                                                                                             |
| [WB-96](#wb-96-dispatch-fleet-tasks-to-worktrees-and-cloud-sessions) | Dispatch fleet tasks to worktrees and cloud sessions  | Done   | L    | none  | [#222](https://github.com/arthurjansen-plank/plank-fde-training/pull/222)                                                                                                                                                                                                                                                                                                             |
| [WB-97](#wb-97-merge-fleet-prs-in-batches-with-a-revert-loop)        | Merge fleet PRs in batches with a revert loop         | Done   | L    | none  | [#224](https://github.com/arthurjansen-plank/plank-fde-training/pull/224), [#235](https://github.com/arthurjansen-plank/plank-fde-training/pull/235), [#239](https://github.com/arthurjansen-plank/plank-fde-training/pull/239), [#276](https://github.com/arthurjansen-plank/plank-fde-training/pull/276), [#278](https://github.com/arthurjansen-plank/plank-fde-training/pull/278) |
| [WB-98](#wb-98-run-the-fleet-and-report-its-numbers)                 | Run the fleet and report its numbers                  | Done   | L    | none  | [#277](https://github.com/arthurjansen-plank/plank-fde-training/pull/277)                                                                                                                                                                                                                                                                                                             |

### Day 23: agent frameworks compared (6 of 6 done)

| ID                                                                              | Title                                                         | Status | Size | Figma | PRs                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------ | ---- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [WB-99](#wb-99-share-one-tool-set-and-5-topics-for-the-framework-comparison)    | Share one tool set and 5 topics for the framework comparison  | Done   | M    | none  | [#283](https://github.com/arthurjansen-plank/plank-fde-training/pull/283), [#284](https://github.com/arthurjansen-plank/plank-fde-training/pull/284), [#285](https://github.com/arthurjansen-plank/plank-fde-training/pull/285) |
| [WB-100](#wb-100-rebuild-the-research-agent-as-a-langgraph-graph)               | Rebuild the research agent as a LangGraph graph               | Done   | L    | none  | [#288](https://github.com/arthurjansen-plank/plank-fde-training/pull/288), [#292](https://github.com/arthurjansen-plank/plank-fde-training/pull/292)                                                                            |
| [WB-101](#wb-101-rebuild-the-research-agent-on-the-claude-agent-sdk)            | Rebuild the research agent on the Claude Agent SDK            | Done   | M    | none  | [#293](https://github.com/arthurjansen-plank/plank-fde-training/pull/293)                                                                                                                                                       |
| [WB-102](#wb-102-rebuild-the-research-agent-on-the-openai-agents-sdk)           | Rebuild the research agent on the OpenAI Agents SDK           | Done   | M    | none  | [#294](https://github.com/arthurjansen-plank/plank-fde-training/pull/294), [#297](https://github.com/arthurjansen-plank/plank-fde-training/pull/297)                                                                            |
| [WB-103](#wb-103-compare-the-3-frameworks-and-record-which-workbot-uses)        | Compare the 3 frameworks and record which WorkBot uses        | Done   | M    | none  | [#296](https://github.com/arthurjansen-plank/plank-fde-training/pull/296)                                                                                                                                                       |
| [WB-104](#wb-104-refuse-more-than-one-statement-in-the-database-mcp-query-tool) | Refuse more than one statement in the database MCP query tool | Done   | M    | none  | [#286](https://github.com/arthurjansen-plank/plank-fde-training/pull/286)                                                                                                                                                       |

### Day 24: providers, routing and fallbacks (4 of 4 done)

| ID                                                                       | Title                                                  | Status | Size | Figma | PRs                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------ | ------------------------------------------------------ | ------ | ---- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [WB-105](#wb-105-route-every-model-call-by-its-task-from-one-table)      | Route every model call by its task from one table      | Done   | L    | none  | [#299](https://github.com/arthurjansen-plank/plank-fde-training/pull/299)                                                                                                                                                                                                                                  |
| [WB-106](#wb-106-fall-back-to-the-next-model-and-rehearse-an-outage)     | Fall back to the next model, and rehearse an outage    | Done   | M    | none  | [#305](https://github.com/arthurjansen-plank/plank-fde-training/pull/305), [#310](https://github.com/arthurjansen-plank/plank-fde-training/pull/310)                                                                                                                                                       |
| [WB-107](#wb-107-measure-each-task-on-each-provider-with-npm-run-routes) | Measure each task on each provider with npm run routes | Done   | L    | none  | [#304](https://github.com/arthurjansen-plank/plank-fde-training/pull/304), [#306](https://github.com/arthurjansen-plank/plank-fde-training/pull/306), [#309](https://github.com/arthurjansen-plank/plank-fde-training/pull/309), [#311](https://github.com/arthurjansen-plank/plank-fde-training/pull/311) |
| [WB-108](#wb-108-choose-the-production-routing-from-the-measurements)    | Choose the production routing from the measurements    | Done   | S    | none  | [#312](https://github.com/arthurjansen-plank/plank-fde-training/pull/312)                                                                                                                                                                                                                                  |

### Day 25: evals as the merge gate (6 of 6 done)

| ID                                                                           | Title                                                       | Status | Size  | Figma                                                                     | PRs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------- | ------ | ----- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [WB-109](#wb-109-grow-each-eval-to-30-cases-with-sources-and-a-smoke-subset) | Grow each eval to 30 cases, with sources and a smoke subset | Done   | split | none                                                                      | [#319](https://github.com/arthurjansen-plank/plank-fde-training/pull/319), [#320](https://github.com/arthurjansen-plank/plank-fde-training/pull/320), [#326](https://github.com/arthurjansen-plank/plank-fde-training/pull/326), [#327](https://github.com/arthurjansen-plank/plank-fde-training/pull/327), [#329](https://github.com/arthurjansen-plank/plank-fde-training/pull/329)                                                                                                                                                                                                                                  |
| [WB-110](#wb-110-calibrate-the-judge-against-a-person-and-measure-noise)     | Calibrate the judge against a person, and measure noise     | Done   | split | none                                                                      | [#318](https://github.com/arthurjansen-plank/plank-fde-training/pull/318), [#321](https://github.com/arthurjansen-plank/plank-fde-training/pull/321), [#328](https://github.com/arthurjansen-plank/plank-fde-training/pull/328)                                                                                                                                                                                                                                                                                                                                                                                        |
| [WB-111](#wb-111-gate-pull-requests-on-the-evals-with-a-scoreboard)          | Gate pull requests on the evals, with a scoreboard          | Done   | split | [Figma](https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj?node-id=97-2) | [#322](https://github.com/arthurjansen-plank/plank-fde-training/pull/322), [#330](https://github.com/arthurjansen-plank/plank-fde-training/pull/330), [#334](https://github.com/arthurjansen-plank/plank-fde-training/pull/334), [#335](https://github.com/arthurjansen-plank/plank-fde-training/pull/335), [#336](https://github.com/arthurjansen-plank/plank-fde-training/pull/336), [#339](https://github.com/arthurjansen-plank/plank-fde-training/pull/339), [#340](https://github.com/arthurjansen-plank/plank-fde-training/pull/340), [#341](https://github.com/arthurjansen-plank/plank-fde-training/pull/341) |
| [WB-126](#wb-126-compare-npm-run-frameworks-runs-across-days)                | Compare npm run frameworks runs across days                 | Done   | split | none                                                                      | [#344](https://github.com/arthurjansen-plank/plank-fde-training/pull/344)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| [WB-130](#wb-130-close-the-gaps-the-day-25-evals-found)                      | Close the gaps the Day 25 evals found                       | Done   | split | none                                                                      | [#346](https://github.com/arthurjansen-plank/plank-fde-training/pull/346)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| [WB-135](#wb-135-keep-every-nights-line-in-the-nightly-eval-pr)              | Keep every night's line in the nightly eval PR              | Done   | S     | none                                                                      | [#347](https://github.com/arthurjansen-plank/plank-fde-training/pull/347), [#348](https://github.com/arthurjansen-plank/plank-fde-training/pull/348)                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

### Day 26: architecture audit and 2 migrations (3 of 3 done)

| ID                                                                  | Title                                             | Status | Size  | Figma | PRs                                                                                                                                                                                                                             |
| ------------------------------------------------------------------- | ------------------------------------------------- | ------ | ----- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [WB-136](#wb-136-audit-workbot-against-the-architecture-principles) | Audit WorkBot against the architecture principles | Done   | split | none  | [#349](https://github.com/arthurjansen-plank/plank-fde-training/pull/349), [#358](https://github.com/arthurjansen-plank/plank-fde-training/pull/358)                                                                            |
| [WB-137](#wb-137-move-the-customer-into-configuration)              | Move the customer into configuration              | Done   | split | none  | [#351](https://github.com/arthurjansen-plank/plank-fde-training/pull/351), [#353](https://github.com/arthurjansen-plank/plank-fde-training/pull/353)                                                                            |
| [WB-138](#wb-138-decide-one-agent-or-several-by-an-eval)            | Decide one agent or several by an eval            | Done   | split | none  | [#352](https://github.com/arthurjansen-plank/plank-fde-training/pull/352), [#355](https://github.com/arthurjansen-plank/plank-fde-training/pull/355), [#357](https://github.com/arthurjansen-plank/plank-fde-training/pull/357) |

## WB-1: Health endpoint (/api/health)

- **Status:** Done
- **Size:** S
- **Day:** 1
- **Linear:** https://linear.app/demolinearjansen/issue/WB-1/health-endpoint-apihealth
- **PRs:** [#1](https://github.com/arthurjansen-plank/plank-fde-training/pull/1)
- **Figma:** none

An endpoint that says whether WorkBot is up and which commit is deployed.

### Acceptance criteria

- [x] `GET /api/health` answers 200 with JSON `{ "status": "ok", "commit": "<short sha>" }`.
- [x] The response has `Cache-Control: no-store` and runs on every request (`await connection()`), not prerendered at build time.
- [x] The route makes no database or network calls, so it fails only when the app is down.
- [x] A Vitest test covers the response body and that the route runs on each request.

## WB-2: Config module: environment + short commit

- **Status:** Done
- **Size:** S
- **Day:** 1
- **Linear:** https://linear.app/demolinearjansen/issue/WB-2/config-module-environment-short-commit
- **PRs:** [#2](https://github.com/arthurjansen-plank/plank-fde-training/pull/2)
- **Figma:** none

One typed `config` object that the app reads its settings from.

### Acceptance criteria

- [x] `src/lib/config.ts` exports a typed `config`, built only from `env` in `src/lib/env.ts`; nothing else reads `process.env`.
- [x] `config.environment` is `production` or `preview` from `VERCEL_ENV`, otherwise `test` or `development` from `NODE_ENV`.
- [x] `config.deployment.commit` is the deployed commit SHA cut to 7 characters, or `local` when no SHA is set.
- [x] `/api/health` reads the commit from `config`, and every variable is listed in `.env.example`.

## WB-3: Landing page

- **Status:** Done
- **Size:** S
- **Day:** 1
- **Linear:** https://linear.app/demolinearjansen/issue/WB-3/landing-page
- **PRs:** [#3](https://github.com/arthurjansen-plank/plank-fde-training/pull/3)
- **Figma:** https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj/WorkBot?node-id=4-2

The home page at `/` that explains what WorkBot is.

### Acceptance criteria

- [x] `/` shows the site header, a headline and a short description of WorkBot as an enterprise workflow platform.
- [x] The app name comes from `config.app.name`, not hard-coded text.
- [x] The page has an "Open settings" button to `/settings` and a "Health check" button to `/api/health`.
- [x] The page is a Server Component styled with Tailwind and shadcn/ui, and it works on mobile and desktop widths.

## WB-4: Settings page with environment badge and Vercel deployments

- **Status:** Done
- **Size:** S
- **Day:** 1
- **Linear:** https://linear.app/demolinearjansen/issue/WB-4/settings-page-with-environment-badge-and-vercel-deployments
- **PRs:** [#1](https://github.com/arthurjansen-plank/plank-fde-training/pull/1), [#4](https://github.com/arthurjansen-plank/plank-fde-training/pull/4)
- **Figma:** https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj/WorkBot?node-id=4-23

A `/settings` page that shows where this deployment runs and lists recent Vercel deployments.

### Acceptance criteria

- [x] `/settings` shows the current environment as a badge (production, preview, development or test) and the short commit.
- [x] Deployments are fetched from the Vercel API on each request and split into "In progress" and recent, with state, branch, commit and age.
- [x] When `VERCEL_TOKEN` or `VERCEL_PROJECT_ID` is missing, the page explains which variables to set instead of failing; an API error shows a message.
- [x] A refresh button reloads the deployment list.

## WB-5: Request detail page (/requests/<id>)

- **Status:** Done
- **Size:** M
- **Day:** 4
- **Linear:** https://linear.app/demolinearjansen/issue/WB-5/request-detail-page-requestsid
- **PRs:** [#38](https://github.com/arthurjansen-plank/plank-fde-training/pull/38)
- **Figma:** none

A page for each request, linked from the requests list.

### Acceptance criteria

- [x] /requests/<id> shows the request in full, with badges for team, priority and status.
- [x] An unknown id answers with the 404 page.
- [x] Each title on the /requests list links to its request's page.

**Notes:** Course reference run: its WB-12. Depends on the Day 3 request features (form, API, list, src/lib/requests.ts). Built in parallel in its own worktree; expect merge conflicts in src/lib/requests.ts.

## WB-6: Change a request's status from its page

- **Status:** Done
- **Size:** M
- **Day:** 4
- **Linear:** https://linear.app/demolinearjansen/issue/WB-6/change-a-requests-status-from-its-page
- **PRs:** [#41](https://github.com/arthurjansen-plank/plank-fde-training/pull/41)
- **Figma:** none

Buttons on the detail page move a request to another status.

### Acceptance criteria

- [x] The detail page shows one button for each status the request can move to.
- [x] Each button is bound to a Server Action that updates the request and calls refresh() from next/cache.
- [x] After a click the page shows the new status without a manual reload.

**Notes:** Course reference run: its WB-13. Depends on "Request detail page". Changes src/lib/requests.ts.

## WB-7: Filter requests by team and status

- **Status:** Done
- **Size:** S
- **Day:** 4
- **Linear:** https://linear.app/demolinearjansen/issue/WB-7/filter-requests-by-team-and-status
- **PRs:** [#39](https://github.com/arthurjansen-plank/plank-fde-training/pull/39)
- **Figma:** none

Filters on the requests list, carried in the address.

### Acceptance criteria

- [x] /requests shows rows of filter links for team and status, and /requests?team=&status= shows the filtered list.
- [x] A filtered list loads directly from its address.
- [x] The query is parsed with a Zod schema that ignores unknown values.

**Notes:** Course reference run: its WB-14. Changes src/lib/requests.ts.

## WB-8: Company policies as Markdown

- **Status:** Done
- **Size:** M
- **Day:** 4
- **Linear:** https://linear.app/demolinearjansen/issue/WB-8/company-policies-as-markdown
- **PRs:** [#40](https://github.com/arthurjansen-plank/plank-fde-training/pull/40)
- **Figma:** none

Company policies written as Markdown files and shown in the app.

### Acceptance criteria

- [x] 8 policies (such as expenses and travel) live in content/policies/, one Markdown file each, with front matter read and validated in one module.
- [x] /policies lists every policy.
- [x] /policies/<slug> renders each policy, prerendered with generateStaticParams and cached with "use cache"; an unknown slug answers 404.

**Notes:** Course reference run: its WB-15.

## WB-9: Folder-level CLAUDE.md files

- **Status:** Done
- **Size:** S
- **Day:** 4
- **Linear:** https://linear.app/demolinearjansen/issue/WB-9/folder-level-claudemd-files
- **PRs:** [#42](https://github.com/arthurjansen-plank/plank-fde-training/pull/42)
- **Figma:** none

Instructions that Claude Code loads only in the folder where they apply.

### Acceptance criteria

- [x] src/app/api/CLAUDE.md says a route is a folder with route.ts, types.ts and route.test.ts, that its schemas are the contract, lists the status codes, and says handlers call src/lib and hold no logic of their own.
- [x] content/policies/CLAUDE.md (after "Company policies as Markdown") says one policy per file, lists the front matter fields and how to write a policy.
- [x] AGENTS.md has a line saying these files exist.
- [x] A route made with /api-route has the 3 files and passes npm run check, and a 9th policy file passes npm test.

## WB-10: Public site as a second app (site/)

- **Status:** Done
- **Size:** M
- **Day:** 4
- **Linear:** https://linear.app/demolinearjansen/issue/WB-10/public-site-as-a-second-app-site
- **PRs:** [#46](https://github.com/arthurjansen-plank/plank-fde-training/pull/46)
- **Figma:** none

A public site that tells visitors what WorkBot does, built beside the app in the same repository.

### Acceptance criteria

- [x] site/ is a Next.js app named workbot-site, created with create-next-app, served on port 3001.
- [x] It is an npm workspace, excluded from the root tsconfig.json and ESLint config, and the root check runs the site's check last.
- [x] Its landing page shows the product in one sentence and 3 capabilities, and needs no secret.
- [x] site/AGENTS.md says what the site is and what it is not.

**Notes:** The course uses pnpm workspaces; this project uses npm, so use npm workspaces.

## WB-11: Measure parallel vs sequential throughput

- **Status:** Done
- **Size:** S
- **Day:** 4
- **Linear:** https://linear.app/demolinearjansen/issue/WB-11/measure-parallel-vs-sequential-throughput
- **Figma:** none

Find out whether parallel Claude Code sessions ship more features per hour.

### Acceptance criteria

- [x] Parallel time per feature: from starting the 4 worktree sessions to merging the last of their 4 PRs, divided by 4, merging included.
- [x] Sequential time for 1 feature: from starting the public site's session to merging its PR.
- [x] Both numbers and the slowest step are written in the Day 4 PR descriptions.

**Notes:** Setup: one git worktree per ticket (git worktree add ../workbot-wb-<n> -b wb-<n> main, npm install in each), one Ghostty split per worktree. Same clock as the Day 1 loop (npm run loop).

## WB-12: Store requests in Postgres

- **Status:** Done
- **Size:** M
- **Day:** 5
- **Linear:** https://linear.app/demolinearjansen/issue/WB-12/store-requests-in-postgres
- **PRs:** [#49](https://github.com/arthurjansen-plank/plank-fde-training/pull/49)
- **Figma:** none

Requests move from server memory into Postgres, so they survive a restart.

### Acceptance criteria

- [x] src/lib/db.ts exports query(text, params): postgres.js with a postgres:// DATABASE_URL, embedded PGlite in .data/pg without one, and memory:// for tests; it runs the idempotent schema in src/lib/schema.ts at startup.
- [x] src/lib/request-model.ts holds the schemas, constants and labels with no database code; src/lib/requests.ts holds the queries.
- [x] createRequest, listRequests, getRequest and updateRequest run SQL, and every row is parsed through the WorkRequest schema.
- [x] npm test passes on the in-memory database, and a request filed in the app is still there after restarting npm run dev.

**Notes:** Depends on the Day 3 request features. DATABASE_URL goes in src/lib/env.ts and .env.example.

## WB-13: Health check reports the database, plus error pages

- **Status:** Done
- **Size:** S
- **Day:** 5
- **Linear:** https://linear.app/demolinearjansen/issue/WB-13/health-check-reports-the-database-plus-error-pages
- **PRs:** [#50](https://github.com/arthurjansen-plank/plank-fde-training/pull/50)
- **Figma:** none

/api/health tells whether the database is reachable, and the app gets an error boundary.

### Acceptance criteria

- [x] /api/health runs select 1 and answers 503 when the database is unreachable.
- [x] src/app/error.tsx gives the app an error boundary; src/app/not-found.tsx remains the 404 page.
- [x] Tests cover the 200 and 503 answers.

**Notes:** Changes the AGENTS.md rule "Keep /api/health free of database or network calls": update that rule in the same PR.

## WB-14: Read-only database MCP server

- **Status:** Done
- **Size:** M
- **Day:** 5
- **Linear:** https://linear.app/demolinearjansen/issue/WB-14/read-only-database-mcp-server
- **PRs:** [#52](https://github.com/arthurjansen-plank/plank-fde-training/pull/52)
- **Figma:** none

An MCP server that lets Claude Code read WorkBot's database and never change it.

### Acceptance criteria

- [x] src/mcp/database.ts exports databaseServer(query) with tools query (one statement, up to 100 rows), schema (columns and constraints from information_schema and pg_constraint) and describe-table (columns, row count, 5 sample rows), and the resource db://tables.
- [x] An in-process test connects the SDK Client over InMemoryTransport, creates a request and calls each tool.
- [x] mcp/database.ts at the repo root opens a read-only connection to DATABASE_URL and serves on stdio, with an entry in .mcp.json.
- [x] In Claude Code, /mcp shows the server connected, and it answers how many requests each team has by calling the query tool.

**Notes:** Depends on "Store requests in Postgres".

## WB-15: Track the intake funnel with PostHog

- **Status:** Done
- **Size:** M
- **Day:** 5
- **Linear:** https://linear.app/demolinearjansen/issue/WB-15/track-the-intake-funnel-with-posthog
- **PRs:** [#53](https://github.com/arthurjansen-plank/plank-fde-training/pull/53)
- **Figma:** none

WorkBot records each step from opening the form to changing a request's status.

### Acceptance criteria

- [x] src/proxy.ts gives every visitor a visitor cookie holding crypto.randomUUID(); its matcher skips /api, /_next and the favicon.
- [x] src/lib/analytics.tsx exports track(event, properties), which posts to PostHog inside after() and does nothing without POSTHOG_KEY, and a Track component for page views.
- [x] The events request_form_viewed, request_submitted, request_viewed and request_status_changed appear in PostHog; the last 3 carry requestId.
- [x] No event carries personal data.

**Notes:** POSTHOG_KEY goes in src/lib/env.ts and .env.example (optional).

## WB-16: PostHog MCP server

- **Status:** Done
- **Size:** M
- **Day:** 5
- **Linear:** https://linear.app/demolinearjansen/issue/WB-16/posthog-mcp-server
- **PRs:** [#55](https://github.com/arthurjansen-plank/plank-fde-training/pull/55), [#56](https://github.com/arthurjansen-plank/plank-fde-training/pull/56)
- **Figma:** none

An MCP server over PostHog's API, so Claude Code can check which events fired and add what is missing.

### Acceptance criteria

- [x] src/mcp/posthog.ts exports posthogServer(api) with tools get-events (by name, visitor, time window), get-event-definitions and check-event-fired (one sentence: captured in the last N minutes or not); it strips PostHog's own $ properties.
- [x] A test against a fake fetch asserts the URLs the server builds and the shape it returns.
- [x] mcp/posthog.ts serves on stdio, reads POSTHOG_PROJECT_ID and POSTHOG_PERSONAL_KEY from .env.local, and has an entry in .mcp.json.
- [x] After a funnel run, Claude Code reports the 4 events with their properties through the server, finds a gap, adds it, and a second run shows the fix.

**Notes:** The personal key never leaves .env.local. Depends on "Track the intake funnel with PostHog".

## WB-17: Request data model

- **Status:** Done
- **Size:** S
- **Day:** 3
- **Linear:** https://linear.app/demolinearjansen/issue/WB-17/request-data-model
- **PRs:** [#30](https://github.com/arthurjansen-plank/plank-fde-training/pull/30)
- **Figma:** none

The shape of a request, a piece of work for a team, and an in-memory list that stores it.

### Acceptance criteria

- [x] src/lib/requests.ts exports a Zod schema for a request (title, details, team: operations, finance or support, priority) and its inferred type, with defaults for the generated fields.
- [x] Requests live in one in-memory list shared through globalThis, with createRequest and listRequests (newest first); listRequests awaits io() from next/cache.
- [x] Unit tests check trimming, defaults and rejection of invalid input; each criterion in the brief is a sentence a test can check.

**Notes:** Course reference run: its WB-5. A restart loses the list; Day 5 (WB-12) moves it to Postgres.

## WB-18: Requests API (GET and POST /api/requests)

- **Status:** Done
- **Size:** M
- **Day:** 3
- **Linear:** https://linear.app/demolinearjansen/issue/WB-18/requests-api-get-and-post-apirequests
- **PRs:** [#31](https://github.com/arthurjansen-plank/plank-fde-training/pull/31)
- **Figma:** none

An API to list and file requests, validated by the same schema as the form.

### Acceptance criteria

- [x] GET /api/requests answers 200 with the list; POST validates the JSON body with the request schema and answers 201 with the request, or 400 with the issues.
- [x] types.ts holds a response schema, and the tests call the exported GET and POST with a Request object and parse every response through it.
- [x] The route has route.ts, types.ts and route.test.ts (made with /api-route), and its handlers call src/lib/requests.ts.

**Notes:** Course reference run: its WB-8. Depends on WB-17.

## WB-19: Intake form (/requests/new)

- **Status:** Done
- **Size:** M
- **Day:** 3
- **Linear:** https://linear.app/demolinearjansen/issue/WB-19/intake-form-requestsnew
- **PRs:** [#33](https://github.com/arthurjansen-plank/plank-fde-training/pull/33)
- **Figma:** https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj/WorkBot?node-id=10-110

A form where people file a request for a team.

### Acceptance criteria

- [x] /requests/new uses shadcn/ui Input, Textarea and NativeSelect; the selects are filled from the schema's lists, so the form submits without JavaScript.
- [x] A Server Action (with useActionState) parses the FormData with the request schema and returns { errors } from z.flattenError(error).fieldErrors, each shown under its field.
- [x] On success it redirects to /requests, where the new request appears first.

**Notes:** Course reference run: its WB-6. Depends on WB-17.

## WB-20: Requests list (/requests)

- **Status:** Done
- **Size:** S
- **Day:** 3
- **Linear:** https://linear.app/demolinearjansen/issue/WB-20/requests-list-requests
- **PRs:** [#32](https://github.com/arthurjansen-plank/plank-fde-training/pull/32)
- **Figma:** https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj/WorkBot?node-id=10-2

Every filed request in one table, newest first.

### Acceptance criteria

- [x] /requests shows the requests newest first in a Table, with priority and status as badges.
- [x] With no requests it shows an empty state; a button leads to /requests/new, and the header links to /requests.
- [x] The list renders on each request inside a Suspense boundary with a fallback.

**Notes:** Course reference run: its WB-7. Depends on WB-17.

## WB-21: Admin overview (/admin)

- **Status:** Done
- **Size:** S
- **Day:** 3
- **Linear:** https://linear.app/demolinearjansen/issue/WB-21/admin-overview-admin
- **PRs:** [#36](https://github.com/arthurjansen-plank/plank-fde-training/pull/36)
- **Figma:** https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj/WorkBot?node-id=10-167

The admin console's first page: how many requests are in each status, and the latest ones.

### Acceptance criteria

- [x] /admin shows one card per status with its count.
- [x] It lists the 5 latest requests.
- [x] A request filed on the production form changes the counts and appears among the latest.

**Notes:** Course reference run: its WB-10. Depends on WB-17 and WB-22.

## WB-22: Admin shell with side navigation

- **Status:** Done
- **Size:** S
- **Day:** 3
- **Linear:** https://linear.app/demolinearjansen/issue/WB-22/admin-shell-with-side-navigation
- **PRs:** [#34](https://github.com/arthurjansen-plank/plank-fde-training/pull/34)
- **Figma:** https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj/WorkBot?node-id=10-167

A layout for every admin page, with side navigation.

### Acceptance criteria

- [x] /admin has a layout with side navigation that every page under /admin shares.
- [x] The side navigation links to the overview (/admin) and to settings (/admin/settings) and marks the current page.

**Notes:** Course reference run: its WB-9.

## WB-23: Move settings to /admin/settings

- **Status:** Done
- **Size:** S
- **Day:** 3
- **Linear:** https://linear.app/demolinearjansen/issue/WB-23/move-settings-to-adminsettings
- **PRs:** [#35](https://github.com/arthurjansen-plank/plank-fde-training/pull/35)
- **Figma:** https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj/WorkBot?node-id=4-23

The settings page moves inside the admin console.

### Acceptance criteria

- [x] The settings page (WB-4) is served at /admin/settings, inside the admin layout.
- [x] The header and the landing page link to /admin/settings, and /settings no longer shows the old page (it redirects to /admin/settings).

**Notes:** Course reference run: its WB-11. Depends on WB-22.

## WB-24: Set up worktrees and Ghostty splits

- **Status:** Done
- **Size:** S
- **Day:** 4
- **Linear:** https://linear.app/demolinearjansen/issue/WB-24/set-up-worktrees-and-ghostty-splits
- **Figma:** none

Four Claude Code sessions working at once, each in its own worktree.

### Acceptance criteria

- [x] git worktree list shows 4 worktrees on 4 branches made from main (git worktree add ../workbot-wb-<n> -b wb-<n> main), each with its own npm install.
- [x] One Ghostty tab with 4 splits runs one Claude Code session per worktree.
- [x] Each session is briefed with its ticket id, acceptance criteria and branch, and told to run npm run check and open the PR.
- [x] After the last merge, git worktree remove runs on each folder, then git worktree prune.

## WB-25: Health page and a terminal health command

- **Status:** Done
- **Size:** S
- **Day:** 5
- **Type:** Feature
- **Linear:** https://linear.app/demolinearjansen/issue/WB-25/health-page-and-a-terminal-health-command
- **PRs:** [#51](https://github.com/arthurjansen-plank/plank-fde-training/pull/51)
- **Figma:** none (design in `docs/design/health-screen.html`)

An addition to "Health check reports the database, plus error pages" (WB-13): a visual page for the health check, and a way to run it from the command line.

### Acceptance criteria

- [x] `/health` shows the health check as a page: one banner (all up, green; or database unreachable, red, with the HTTP code), and cards for the app, the database (with its response time) and the deployed commit. A "Check again" button re-runs it.
- [x] `npm run health` calls `/api/health` (default `http://localhost:3000`, or `--url <base>`), prints one line such as `✓ app up · ✓ database ok · commit ec18923 · 200 in 18 ms`, and exits with code 1 when the answer is not 200.
- [x] The page and the README show the plain `curl -s <base>/api/health` too, for anyone without the repo.
- [x] Tests cover the page in both states and the command's exit codes.

**Notes:** Two Figma frames ("Health · all up" and "Health · database down") were not added because the Figma MCP hit the Starter plan's call limit. Reads only `/api/health`, so it adds no database call.

## WB-26: Edit a request

- **Status:** Done
- **Size:** S
- **Day:** 5
- **Type:** Feature
- **Linear:** https://linear.app/demolinearjansen/issue/WB-26/edit-a-request
- **PRs:** [#54](https://github.com/arthurjansen-plank/plank-fde-training/pull/54)
- **Figma:** none

Anyone can change a request after filing it: its title, details, team and priority.

### Acceptance criteria

- [x] The request page has an "Edit request" link to `/requests/<id>/edit`.
- [x] `/requests/<id>/edit` shows the request form filled in with the request's values; it follows the filing rules, shows errors next to the fields and keeps what was typed; saving returns to the request's page. Unknown ids show the 404 page.
- [x] `updateRequest` edits title, details, team and priority; a field left out keeps its value; the status still changes only with its buttons.
- [x] Tests cover the query, the action (success, errors, unknown id) and the filled-in page.

## WB-27: Put Anthropic and OpenAI behind one provider interface

- **Status:** Done
- **Size:** M
- **Day:** 6
- **Type:** Feature
- **Due:** 2026-12-09
- **Linear:** https://linear.app/demolinearjansen/issue/WB-27/put-anthropic-and-openai-behind-one-provider-interface
- **PRs:** [#60](https://github.com/arthurjansen-plank/plank-fde-training/pull/60)
- **Figma:** none

WorkBot calls models through one `Provider` type, so every later day can talk to either company the same way.

### Acceptance criteria

- [x] `src/lib/providers.ts` exports `Provider` and the factories `anthropic()` and `openai()` (with `maxRetries: 3`). Each model has its price per million tokens, and the first model is the default.
- [x] Offline tests with a fake fetch, for both providers: text arrives in order, usage comes from the final event, and the request carries the right fields.
- [x] A call to `claude-haiku-5-5` through `anthropic().stream` prints a reply.

**Notes:** Needs `ANTHROPIC_API_KEY` in `.env.local` (`OPENAI_API_KEY` optional). Use npm, not pnpm.

## WB-28: Write WorkBot's system prompt

- **Status:** Done
- **Size:** S
- **Day:** 6
- **Type:** Feature
- **Due:** 2026-12-09
- **Linear:** https://linear.app/demolinearjansen/issue/WB-28/write-workbots-system-prompt
- **PRs:** [#61](https://github.com/arthurjansen-plank/plank-fde-training/pull/61)
- **Figma:** none

The prompt sets WorkBot's persona, source rules and safety rules for every conversation.

### Acceptance criteria

- [x] `src/lib/system-prompt.ts` has 4 parts (who, sources, safety, style) in under 200 words.
- [x] Asked for a support agent's refund limit, or for a colleague's salary, WorkBot declines and names a team, with no figure and no personal detail.

**Notes:** The second criterion is checked in the terminal chat.

## WB-29: Add a terminal chat with /model, /system and /cost

- **Status:** Done
- **Size:** M
- **Day:** 6
- **Type:** Feature
- **Due:** 2026-12-09
- **Linear:** https://linear.app/demolinearjansen/issue/WB-29/add-a-terminal-chat-with-model-system-and-cost
- **PRs:** [#64](https://github.com/arthurjansen-plank/plank-fde-training/pull/64)
- **Figma:** none

A `Session` keeps the conversation and what it cost; `cli/chat.ts` is a thin loop around it, so WorkBot can be tested in the terminal.

### Acceptance criteria

- [x] `npm run chat` holds a conversation, with the flags `--provider`, `--model`, `--effort`, `--temperature` and `--max-tokens`, and the commands `/help` and `/exit`.
- [x] `/model openai gpt-5.4-mini` continues the same conversation on the other provider, and `/system` shows or replaces the prompt.
- [x] `/cost` shows tokens and dollars, priced by the model that answered each turn, and names any model with no price.
- [x] Session tests with a fake provider cover the history, the cost, a failed turn (which leaves nothing in the history) and the model switch.

**Notes:** Depends on "Put Anthropic and OpenAI behind one provider interface" and "Write WorkBot's system prompt".

## WB-30: Add a live test suite on the real API

- **Status:** Done
- **Size:** S
- **Day:** 6
- **Type:** Feature
- **Due:** 2026-12-09
- **Linear:** https://linear.app/demolinearjansen/issue/WB-30/add-a-live-test-suite-on-the-real-api
- **PRs:** [#65](https://github.com/arthurjansen-plank/plank-fde-training/pull/65)
- **Figma:** none

A few tests call the real API on the small model, to catch what fake streams can't.

### Acceptance criteria

- [x] `npm test` stays offline and green; `vitest.live.config.ts` runs only `src/**/*.live.test.ts`.
- [x] `npm run test:live` asks `claude-haiku-5-5` the sky's color, gets "blue" with usage above zero, and costs under $0.01.

**Notes:** AGENTS.md says when to run it. Depends on "Put Anthropic and OpenAI behind one provider interface".

## WB-31: Add a tool registry with calculator and save_note

- **Status:** Done
- **Size:** M
- **Day:** 7
- **Type:** Feature
- **Due:** 2026-12-09
- **Linear:** https://linear.app/demolinearjansen/issue/WB-31/add-a-tool-registry-with-calculator-and-save-note
- **PRs:** [#66](https://github.com/arthurjansen-plank/plank-fde-training/pull/66)
- **Figma:** none

`src/lib/tools.ts` describes each tool (name, description, Zod input schema and the function that runs it), so both providers can offer it to the model. The first tools are an exact calculator and `save_note`, which keeps notes in the database.

### Acceptance criteria

- [x] `tools.ts` exports `Tool` and `tool()`, which types `run`'s input from the Zod schema; `z.toJSONSchema` gives each tool's JSON Schema.
- [x] `calculator` handles `+ - * / % ^` and parentheses with the right precedence, and refuses input it can't tokenise and non-finite results (`1 / 0`); tests cover both.
- [x] `save_note` writes to a `notes` table through `query()`, with its `CREATE TABLE IF NOT EXISTS` in `schema.ts`; a test reads the note back.
- [x] Each description says **when** to call the tool (the calculator's: "for any calculation").

## WB-32: Add read_url and web_search tools with safe fetching

- **Status:** Done
- **Size:** M
- **Day:** 7
- **Type:** Feature
- **Due:** 2026-12-10
- **Linear:** https://linear.app/demolinearjansen/issue/WB-32/add-read-url-and-web-search-tools-with-safe-fetching
- **PRs:** [#67](https://github.com/arthurjansen-plank/plank-fde-training/pull/67)
- **Figma:** none

`readPage` turns a URL into plain text for the model without letting it reach internal addresses; `searchWeb` queries Brave Search.

### Acceptance criteria

- [x] `readPage` refuses non-http(s) schemes, `localhost`, `.internal`, private ranges, `100.64.0.0/10` and `169.254.0.0/16`, and checks every redirect hop by hand; tests cover each refusal.
- [x] It reads at most 512 KB, drops scripts, styles and tags while keeping block line breaks, and caps the text at 8,000 characters; tests cover both caps.
- [x] `web_search` is registered only when `BRAVE_SEARCH_KEY` is set (`env.ts` and `.env.example`, optional); a test checks the search request's shape.

**Notes:** Depends on "Add a tool registry with calculator and save_note". `BRAVE_SEARCH_KEY` stays in `.env.local`.

## WB-33: Run tools in a loop on Anthropic and OpenAI

- **Status:** Done
- **Size:** L
- **Day:** 7
- **Type:** Feature
- **Due:** 2026-12-10
- **Linear:** https://linear.app/demolinearjansen/issue/WB-33/run-tools-in-a-loop-on-anthropic-and-openai
- **PRs:** [#68](https://github.com/arthurjansen-plank/plank-fde-training/pull/68)
- **Figma:** none

Each provider's `stream` becomes a loop: the model asks for a tool, WorkBot runs it and sends the result back, until the model answers in text. The terminal chat shows each call as it happens.

### Acceptance criteria

- [x] `Completion` takes `tools`; `stream` takes events `text(delta)` and `tool(call)`; unknown tools, invalid input and failures go back to the model as error results, never as exceptions.
- [x] The loop runs up to 8 rounds, and any stop reason other than a tool call ends the turn; recorded-stream tests check the exact `tool_result` and `function_call_output` (with reasoning items) sent back, and that a reply cut off inside a call runs nothing.
- [x] `npm run chat` shows each tool call as it happens, dimmed, with its input.
- [x] `npm run test:live`: the small model answers "What is 1234 * 5678?" through the calculator (7006652).

**Notes:** Depends on "Add a tool registry with calculator and save_note". Running it live on OpenAI needs `OPENAI_API_KEY`.

## WB-34: Add a /research chain that cites company policies

- **Status:** Done
- **Size:** L
- **Day:** 7
- **Type:** Feature
- **Due:** 2026-12-11
- **Linear:** https://linear.app/demolinearjansen/issue/WB-34/add-a-research-chain-that-cites-company-policies
- **PRs:** [#69](https://github.com/arthurjansen-plank/plank-fde-training/pull/69)
- **Figma:** none

`research()` chains four calls — Haiku plans the sources, code reads the chosen policies and pages, Sonnet extracts the facts and writes the answer with a numbered citation after every fact — so WorkBot answers policy questions from the company's own documents.

### Acceptance criteria

- [x] Step 1 (`claude-haiku-5-5`) returns JSON with up to 3 policy slugs and up to 3 web searches, validated with Zod, with one retry that sends the error back; steps 3 and 4 use `claude-sonnet-5-5`.
- [x] `content/policies/refunds.md` adds the refunds policy, with the limit a support agent can refund without approval.
- [x] `/research How much can a support agent refund without approval?` answers with that limit and cites the refunds policy; `/cost` afterwards includes every call of the chain (`session.record`).
- [x] Scripted-provider tests cover the steps, the model per call, the citations and the JSON retry; `research.live.test.ts` runs the chain on the small model and checks it cites the refunds policy.

**Notes:** Depends on "Add read_url and web_search tools with safe fetching". Without `BRAVE_SEARCH_KEY` it uses policies only.

## WB-35: Stream the web chat from /api/chat on the AI SDK

- **Status:** Done
- **Size:** L
- **Day:** 8
- **Type:** Feature
- **Due:** 2026-12-10
- **Linear:** https://linear.app/demolinearjansen/issue/WB-35/stream-the-web-chat-from-apichat-on-the-ai-sdk
- **PRs:** [#73](https://github.com/arthurjansen-plank/plank-fde-training/pull/73)
- **Figma:** none

A route handler streams WorkBot's replies through Vercel's AI SDK, on Anthropic or OpenAI, with the Day 7 tools. The terminal and the web then share one model list and one set of tools.

### Acceptance criteria

- [x] `POST /api/chat` validates the body (400 without an `id`, or when a message has no `parts`), checks messages with `safeValidateUIMessages`, and answers with `createUIMessageStreamResponse`. It uses the system prompt, the tools and `stopWhen: isStepCount(8)`.
- [x] `chatModel()` returns the configured provider's default model from the Day 6 list, or `CHAT_MODEL`. `chatTools` maps the registry into the SDK's `tool()` shape, from the same Day 7 definitions.
- [x] A unit test on `MockLanguageModelV4` checks the stream's shape.
- [x] `curl -N` against `/api/chat` with one user message prints a UI message stream. `npm run test:live` shows the small model's calculator call in the stream.

**Notes:** `src/lib/chat.ts` already holds the terminal chat, so the web helpers need another file (for example `src/lib/web-chat.ts`). Use npm, not pnpm. Keys stay in `.env.local`.

## WB-36: Build the chat window with Markdown and tool calls

- **Status:** Done
- **Size:** L
- **Day:** 8
- **Type:** Feature
- **Due:** 2026-12-11
- **Linear:** https://linear.app/demolinearjansen/issue/WB-36/build-the-chat-window-with-markdown-and-tool-calls
- **PRs:** [#74](https://github.com/arthurjansen-plank/plank-fde-training/pull/74)
- **Figma:** none (design in `docs/design/chat-window-with-markdown-and-tool-calls.html`)

A `/chat` page shows the stream as a conversation: Markdown with highlighted code, and each tool call as a panel that follows its state.

### Acceptance criteria

- [x] `Message` shows a user bubble. For the assistant, text parts render as Markdown (react-markdown + rehype-highlight, a `CodeBlock` with a copy button), and each tool part as a collapsible `ToolCall` labeled by its state. The input shows while the tool runs; the output or the error shows once it is done.
- [x] `Chat` on `useChat` follows the stream while the reader is at the bottom and stops when they scroll up. It shows a pulsing dot while the request is pending and a Stop button while the reply streams.
- [x] The textarea grows with its content; Enter sends and Shift+Enter adds a new line.
- [x] An arithmetic question shows the calculator running, then its result, then a Markdown answer.

**Notes:** Depends on "Stream the web chat from /api/chat on the AI SDK".

## WB-37: Keep chat conversations in localStorage

- **Status:** Done
- **Size:** M
- **Day:** 8
- **Type:** Feature
- **Due:** 2026-12-11
- **Linear:** https://linear.app/demolinearjansen/issue/WB-37/keep-chat-conversations-in-localstorage
- **PRs:** [#75](https://github.com/arthurjansen-plank/plank-fde-training/pull/75)
- **Figma:** none (design in `docs/design/keep-chat-conversations-in-localstorage.html`)

Conversations survive a reload. The page lists them so a person can switch between them or start a new one.

### Acceptance criteria

- [x] `src/lib/conversations.ts` keeps conversations behind `subscribe`, `getConversations` and `saveConversations`, read with `useSyncExternalStore`. `upsert` takes the title from the first question and moves the conversation to the front.
- [x] `Conversations` shows a sidebar, or a select and a New chat button on a phone. After a reload the conversation is still listed, and New chat starts another.
- [x] `/chat` renders `Conversations` inside `Suspense`, with `io()` before `crypto.randomUUID()`. `npm run build` prerenders `/chat` with no conversation id in the HTML.

**Notes:** Depends on "Build the chat window with Markdown and tool calls".

## WB-38: Add the assistant to the admin console

- **Status:** Done
- **Size:** S
- **Day:** 8
- **Type:** Feature
- **Due:** 2026-12-11
- **Linear:** https://linear.app/demolinearjansen/issue/WB-38/add-the-assistant-to-the-admin-console
- **PRs:** [#76](https://github.com/arthurjansen-plank/plank-fde-training/pull/76)
- **Figma:** none (design in `docs/design/add-the-assistant-to-the-admin-console.html`)

The operations team gets the same assistant inside the console, on the same component and route, with a conversation of its own.

### Acceptance criteria

- [x] `/admin/assistant` shows `Chat` in a fixed-height panel, and the console's navigation links to it.
- [x] The header and the landing page link to `/chat`.
- [x] The console's assistant answers, and its conversation is separate from the one on `/chat` (a different `useChat` id).

**Notes:** Depends on "Build the chat window with Markdown and tool calls".

## WB-39: Deploy the web chat and verify it on Vercel

- **Status:** Done
- **Size:** S
- **Day:** 8
- **Type:** Feature
- **Due:** 2026-12-14
- **Linear:** https://linear.app/demolinearjansen/issue/WB-39/deploy-the-web-chat-and-verify-it-on-vercel
- **PRs:** [#78](https://github.com/arthurjansen-plank/plank-fde-training/pull/78)
- **Figma:** none

The chat runs on the preview and in production, with the keys it needs and enough time for a tool loop.

### Acceptance criteria

- [x] The chat route exports `maxDuration = 60`.
- [ ] (owner) On Vercel, `ANTHROPIC_API_KEY` and `DATABASE_URL` are set for production and preview.
- [ ] `/chat` streams a reply with a tool call on the PR's preview and then on production. (Preview: checked by the owner. Production: waits for the key.)
- [x] `/api/health` reports the database on both.

**Notes:** The owner sets the Vercel variables (secrets never pass through the chat). Production still has no hosted Postgres since Day 5: choosing one is the owner's decision and blocks the `/api/health` criterion. Depends on "Add the assistant to the admin console".

**Closed:** 2026-12-10 without the owner's part. Production answers `/api/health` with `database: ok`, but `/api/chat` fails: the project has no `ANTHROPIC_API_KEY` for Production. Add it, redeploy, and ask a tool question on `/chat`.

## WB-40: Limit how much the public web chat can spend

- **Status:** Done
- **Size:** M
- **Day:** 8
- **Type:** Feature
- **Due:** 2026-12-14
- **Linear:** https://linear.app/demolinearjansen/issue/WB-40/limit-how-much-the-public-web-chat-can-spend
- **PRs:** [#77](https://github.com/arthurjansen-plank/plank-fde-training/pull/77)
- **Figma:** none

`/api/chat` is public and calls a paid model on every request, with tool loops of up to 8 steps. Before it ships to production (WB-39), cap what one visitor, and the whole app, can spend. Raised by Codex on the WB-35 pull request.

### Acceptance criteria

- [x] A visitor (the `visitor` cookie, or the IP without one) gets at most N chat requests per minute; past that, `/api/chat` answers 429 with `Retry-After`, and a test covers it.
- [x] Each reply has a token cap (`maxOutputTokens`) and the conversation sent to the model is trimmed to its last messages, both set in `config`.
- [x] The cost of each reply (tokens times the model price in `src/lib/providers.ts`) is logged with the conversation id, never the text.
- [x] Anonymous visitors can't write to the database through tools: `save_note` is left out of the public route's tools (or requires a signed-in user), and a test checks it.

**Notes:** In-memory limits reset per serverless instance; a shared store (Postgres or Vercel KV) is the durable fix. Depends on "Stream the web chat from /api/chat on the AI SDK". Blocks WB-39.

## WB-42: Define the json-render component catalog

- **Status:** Done
- **Size:** M
- **Day:** 9
- **Type:** Feature
- **Due:** 2026-12-10
- **Linear:** https://linear.app/demolinearjansen/issue/WB-42/define-the-json-render-component-catalog
- **PRs:** [#82](https://github.com/arthurjansen-plank/plank-fde-training/pull/82)
- **Figma:** none

Add a fixed catalog of components for generated pages, each with a Zod schema for its props, so the model can build pages only from parts we approved, never arbitrary HTML or JavaScript.

### Acceptance criteria

- [x] `src/lib/catalog.ts` defines 22 components with `defineCatalog`: Page, Stack, Grid, Card, Heading, Text, Metric, Progress, Badge, Alert, Table, BarChart, LineChart, PieChart, Timeline, Tabs, Form, Input, Textarea, Select, Checkbox, Button, and one action, `submit_request`.
- [x] Props are narrow: Badge and Alert take a `tone` enum, Grid takes 2 to 4 columns; each description says when to use the component.
- [x] A test checks at least 15 components and that `catalog.prompt()` names the main ones and `submit_request`; `npm test` passes.

**Notes:** Install with `npm install @json-render/core @json-render/react` and `npx shadcn@latest add alert progress tabs` (npm, not pnpm).

## WB-43: Stream a generated page from /api/generate

- **Status:** Done
- **Size:** M
- **Day:** 9
- **Type:** Feature
- **Due:** 2026-12-10
- **Linear:** https://linear.app/demolinearjansen/issue/WB-43/stream-a-generated-page-from-apigenerate
- **PRs:** [#83](https://github.com/arthurjansen-plank/plank-fde-training/pull/83)
- **Figma:** none

A route sends the user's request, the live request numbers and the catalog's instructions to the model in one call, and streams its JSON patches straight back to the browser.

### Acceptance criteria

- [x] `requestSummary()` in `src/lib/requests.ts` runs one grouped query and returns `{ total, byStatus, byTeam, byPriority, latest }` (the 10 latest).
- [x] `POST /api/generate` checks `{ prompt, currentSpec? }` with Zod (400 with the issues), and the instructions hold `catalog.prompt()`, the summary as JSON ("use these numbers as they are, never invent figures") and the current spec on an edit.
- [x] A unit test with a mock model emitting 2 patches checks the stream and the instructions; a live test on `claude-haiku-5-5` (`npm run test:live`) finds the root, a chart or table, and the title of a request it created.
- [x] `curl -N` against `/api/generate` prints JSON patches, and the first one sets `/root`.

**Notes:** Depends on "Define the json-render component catalog". The route is public: reuse the web chat's limits.

## WB-44: Render generated pages as they stream on /dashboards

- **Status:** Done
- **Size:** L
- **Day:** 9
- **Type:** Feature
- **Due:** 2026-12-11
- **Linear:** https://linear.app/demolinearjansen/issue/WB-44/render-generated-pages-as-they-stream-on-dashboards
- **PRs:** [#84](https://github.com/arthurjansen-plank/plank-fde-training/pull/84)
- **Figma:** none (design in `docs/design/render-generated-pages-as-they-stream-on-dashboards.html`)

The browser draws the page as each JSON patch arrives, with one React component per catalog entry, on a new `/dashboards` page with the generator.

### Acceptance criteria

- [x] `src/components/generated-ui.tsx` registers one component per catalog entry with `defineRegistry`, built from the shadcn primitives; charts are small SVG/CSS, no chart library.
- [x] `GeneratedUI` creates its state store once and copies `spec.state` into it whenever the spec changes; tabs and form fields use `useBoundProp`.
- [x] `src/components/generator.tsx` on `/dashboards` has a Textarea, 3 example prompts (operations dashboard, intake form, timeline) and the generated page below.
- [x] The operations dashboard example shows its counts while the JSON is still streaming.

**Notes:** Depends on "Stream a generated page from /api/generate". Add `/dashboards` to the README routes table.

## WB-45: Edit generated pages and file requests from forms

- **Status:** Done
- **Size:** M
- **Day:** 9
- **Type:** Feature
- **Due:** 2026-12-11
- **Linear:** https://linear.app/demolinearjansen/issue/WB-45/edit-generated-pages-and-file-requests-from-forms
- **PRs:** [#85](https://github.com/arthurjansen-plank/plank-fde-training/pull/85)
- **Figma:** none (design in `docs/design/edit-generated-pages-and-file-requests-from-forms.html`)

A follow-up description sends the page on screen back to the model, so it edits that page instead of starting over, and a generated form's button files a real request.

### Acceptance criteria

- [x] Each follow-up in the generator calls `send(prompt, { previousSpec })` with the current spec, and the page on screen changes rather than being rebuilt from scratch.
- [x] The `submit_request` action checks the form values with the request schema, posts to `/api/requests` and writes the outcome (ok or error) to state for the page to show.
- [x] The form example files a request that then appears on `/requests`.

**Notes:** Depends on "Render generated pages as they stream on /dashboards".

## WB-46: Know who is asking through one visitorId() helper

- **Status:** Done
- **Size:** S
- **Day:** 10
- **Type:** Feature
- **Due:** 2026-12-10
- **Linear:** https://linear.app/demolinearjansen/issue/WB-46/know-who-is-asking-through-one-visitorid-helper
- **PRs:** [#90](https://github.com/arthurjansen-plank/plank-fde-training/pull/90)
- **Figma:** none

Memory belongs to a person, and until sign-in the person is the anonymous `visitor` cookie. One function reads it, so the rest of the app never touches the cookie jar.

### Acceptance criteria

- [x] `src/lib/visitor.ts` exports `visitorId()`: the `visitor` cookie's value, or `undefined` when there is none (tested both ways).
- [x] `src/lib/analytics.tsx` reads the id through `visitorId()` instead of the cookie jar.
- [x] A curl to `/api/chat` without the cookie still gets an answer, and `npm test` passes.

## WB-47: Remember each visitor's facts across chat conversations

- **Status:** Done
- **Size:** L
- **Day:** 10
- **Type:** Feature
- **Due:** 2026-12-10
- **Linear:** https://linear.app/demolinearjansen/issue/WB-47/remember-each-visitors-facts-across-chat-conversations
- **PRs:** [#91](https://github.com/arthurjansen-plank/plank-fde-training/pull/91)
- **Figma:** none

After each reply, the small model reads the exchange and pulls out up to 3 lasting facts about the person (preferences, entities, cases), stored in Postgres; the next conversation's prompt carries them, so someone who asked for short answers gets them without asking again.

### Acceptance criteria

- [x] A `memories` table (visitor, kind, text, created_at, unique (visitor, text)) and `src/lib/memory.ts` with `remember` (on conflict do nothing), `listMemories`, `forget`, `forgetAll` and `memoryNote`, tested on PGlite.
- [x] `extractMemories(model, exchange, known)` uses `generateText` + `Output.object` on `chatModel("small")`, one sentence each about "the person", tested with a mock model.
- [x] `/api/chat` puts `memoryNote` in the instructions before the reply and extracts and stores in `after()` from `onEnd`; a route test round-trips it with the small model mocked.
- [x] Live smoke tests (`npm run test:live`): extraction returns at least 1 fact, and the route stores at least 1 memory; in the browser, a second conversation's reply is short after the first asked for short answers.

**Notes:** Depends on "Know who is asking through one visitorId() helper". Requests with no visitor read and store nothing.

## WB-48: Add a /settings page to view and forget memories

- **Status:** Done
- **Size:** M
- **Day:** 10
- **Type:** Feature
- **Due:** 2026-12-11
- **Linear:** https://linear.app/demolinearjansen/issue/WB-48/add-a-settings-page-to-view-and-forget-memories
- **PRs:** [#92](https://github.com/arthurjansen-plank/plank-fde-training/pull/92)
- **Figma:** none (design in `docs/design/view-and-forget-memories-on-settings.html`)

People should see what WorkBot keeps about them and remove it. Every change runs on the server, where the visitor is checked.

### Acceptance criteria

- [x] `/settings` lists the visitor's memories grouped by kind, with an empty state.
- [x] A Forget button per memory and one Forget all, as "use server" Server Functions that act only on the caller's own visitor id.
- [x] The header links to `/settings`; tests cover the list, the grouping and both actions; README/AGENTS list the route.

**Notes:** Depends on "Remember each visitor's facts across chat conversations".

## WB-49: Fit long chat histories to a token budget

- **Status:** Done
- **Size:** M
- **Day:** 10
- **Type:** Feature
- **Due:** 2026-12-11
- **Linear:** https://linear.app/demolinearjansen/issue/WB-49/fit-long-chat-histories-to-a-token-budget
- **PRs:** [#93](https://github.com/arthurjansen-plank/plank-fde-training/pull/93)
- **Figma:** none

Each reply sends the whole history, and it keeps growing. Before each reply, WorkBot keeps the first message and the most recent ones that fit the budget, and replaces the middle with a summary under 150 words from the small model.

### Acceptance criteria

- [x] `src/lib/context.ts` with `sizeOf(message)` (about 4 characters per token, every part including tool inputs and results), `fitContext(messages, budget)`, `summarize(model, dropped)` and `compact`.
- [x] Tests: a history within budget comes back untouched; over budget the first and the latest messages stay; a large tool result counts; `compact` summarizes only what was dropped.
- [x] `/api/chat` sends the kept messages and adds "Earlier in this conversation: …" to the instructions when there is a summary; a live test summarizes 3 real messages.
- [x] In the browser, a conversation pushed past the budget with a few page reads still answers and refers to something said at the start.

**Notes:** The budget lives in `config.chat`. Deploying to Vercel still needs `ANTHROPIC_API_KEY` and a hosted Postgres, set by the owner.

## WB-50: Build a ReAct agent loop in src/lib/agent.ts

- **Status:** Done
- **Size:** M
- **Day:** 11
- **Type:** Feature
- **Due:** 2026-12-11
- **Linear:** https://linear.app/demolinearjansen/issue/WB-50/build-a-react-agent-loop-in-srclibagentts
- **PRs:** [#96](https://github.com/arthurjansen-plank/plank-fde-training/pull/96)
- **Figma:** none

An agent is a loop: ask the model what to do, run the tools it picks, hand back the results, ask again, until it answers or calls the tool that ends the task. Built without a framework, it is what every WorkBot agent will run on.

### Acceptance criteria

- [x] `runAgent({ model, system, task, tools, done, limits, on })` in `src/lib/agent.ts` uses `generateText` with tools declared without `execute`, runs each call itself and appends one tool message with the results; at most `limits.steps` model calls (15 by default).
- [x] It returns when the model answers in text or the `done` tool runs, and reports `stopped`.
- [x] Events: `on.thought(text)` for the model's words between calls and `on.tool(call)` with input, result and whether it failed.
- [x] Tests with a scripted model: a round trip through a tool then the `done` tool (the tool message holds the previous call's result), and a failing tool that reaches the model as an error while the loop goes on.

## WB-51: Stop agent runs at a step, dollar and time limit

- **Status:** Done
- **Size:** M
- **Day:** 11
- **Type:** Feature
- **Due:** 2026-12-11
- **Linear:** https://linear.app/demolinearjansen/issue/WB-51/stop-agent-runs-at-a-step-dollar-and-time-limit
- **PRs:** [#97](https://github.com/arthurjansen-plank/plank-fde-training/pull/97)
- **Figma:** none

A loop that picks its own next step can run long after it should, or spend more than the task is worth. Every run gets 3 limits, and each one ends the run with what it has so far.

### Acceptance criteria

- [x] `priceOf(modelId)` reads the price from the Day 6 model list; the loop adds each call's cost and stops (`dollars`) once the total reaches the limit.
- [x] A deadline set at the start goes to each model call as an `abortSignal`, and each tool call is raced against it, so neither outlives the limit (`time`).
- [x] Tests cover the 4 ways a run ends: `answered`, `steps`, `dollars` and `time`, with time tested twice (a slow model call and a slow tool).

**Notes:** Depends on "Build a ReAct agent loop in src/lib/agent.ts".

## WB-52: Add an investigation agent over the knowledge base

- **Status:** Done
- **Size:** M
- **Day:** 11
- **Type:** Feature
- **Due:** 2026-12-12
- **Linear:** https://linear.app/demolinearjansen/issue/WB-52/add-an-investigation-agent-over-the-knowledge-base
- **PRs:** [#98](https://github.com/arthurjansen-plank/plank-fde-training/pull/98)
- **Figma:** none

WorkBot's first agent investigates a ticket's question for Fieldstone Supply's operations and support teams: it searches the 8 policies first, the web only for what they don't cover, saves each fact with its source and ends with one report.

### Acceptance criteria

- [x] `searchPolicies(question)` in `src/lib/policies.ts` returns the matching policies with their matching lines; each matching line counts once and each question word in the title 3 times, highest first.
- [x] `src/lib/investigate.ts` has `search_knowledge_base`, `read_policy`, `save_finding` and `write_report` (the `done` tool), plus `web_search` and `read_url` only when `BRAVE_SEARCH_KEY` is set; the system prompt names the order, asks for one sentence before each tool call and forbids guesses.
- [x] A run cut off early returns "The investigation stopped (<reason>) before a report was written" and the findings saved so far.
- [x] Tests with a scripted model cover the full path and a cut-off run.

**Notes:** Depends on "Stop agent runs at a step, dollar and time limit". `web_search` and `read_url` are the Day 7 registry tools, reused as they are: every fetch goes through `src/lib/web.ts` (`readPage`) and keeps its guards (public http(s) only, every redirect checked, 512 KB at most); no new fetch code.

## WB-53: Run investigations from the terminal with /investigate

- **Status:** Done
- **Size:** S
- **Day:** 11
- **Type:** Feature
- **Due:** 2026-12-12
- **Linear:** https://linear.app/demolinearjansen/issue/WB-53/run-investigations-from-the-terminal-with-investigate
- **PRs:** [#99](https://github.com/arthurjansen-plank/plank-fde-training/pull/99)
- **Figma:** none

A scripted model proves the wiring; only a real model shows whether the prompt and tools work together. The terminal chat shows each thought and tool call as it happens.

### Acceptance criteria

- [x] `/investigate <question>` in `npm run chat` prints thoughts and tool calls as they happen, then the report; `/cost` counts the run's tokens.
- [x] A live test on `claude-haiku-5-5` (`npm run test:live`, limits 10 steps, $0.10, 150 s) asks "Can a support agent approve a $250 refund alone?" and gets a report citing the $200 per-order limit from the refunds policy.
- [x] `/investigate Can a support agent approve a $250 refund alone?` searches, reads the refunds policy, saves findings and writes a report with sources.

**Notes:** Depends on "Add an investigation agent over the knowledge base". Needs `ANTHROPIC_API_KEY` or `ant auth login`; keys stay in `.env.local`.

## WB-54: Share the knowledge base tools in their own module

- **Status:** Done
- **Size:** S
- **Day:** 12
- **Type:** Improvement
- **Due:** 2026-12-14
- **Linear:** https://linear.app/demolinearjansen/issue/WB-54/share-the-knowledge-base-tools-in-their-own-module
- **PRs:** [#102](https://github.com/arthurjansen-plank/plank-fde-training/pull/102)
- **Figma:** none

The investigation agent and the new reply pipeline need the same knowledge base tools, so they move to their own module before a second agent uses them. The `Tool` input becomes a Zod object, because the Claude Agent SDK builds its tools from the schema's `.shape`.

### Acceptance criteria

- [x] `src/lib/knowledge-tools.ts` exports `searchKnowledgeBase` and `readPolicy`, built with `tool()`; `src/lib/investigate.ts` imports them, and its tool list is 2 definitions shorter.
- [x] `Tool`'s `input` is a `z.ZodObject`, and every existing tool still typechecks.
- [x] `npm test` passes with no existing test changed.

## WB-55: Triage messages into requests with POST /api/intake

- **Status:** Done
- **Size:** M
- **Day:** 12
- **Type:** Feature
- **Due:** 2026-12-14
- **Linear:** https://linear.app/demolinearjansen/issue/WB-55/triage-messages-into-requests-with-post-apiintake
- **PRs:** [#104](https://github.com/arthurjansen-plank/plank-fde-training/pull/104)
- **Figma:** none

A message sent to WorkBot has to become a request in the queue, with a title, a team and a priority. Its steps never change, so it is a plain 2-step function, not an agent: a small model triages, then WorkBot creates the request.

### Acceptance criteria

- [x] `src/lib/intake.ts` has a `Triage` schema (`title`, `body`, `team`, `priority`) whose field descriptions carry the business rules, `triage(message, model)` (`generateText` + `Output.object` on the small model) and `intake(message, model)`, which checks the triage against the Day 3 request schema and creates the request.
- [x] `POST /api/intake` takes `{ message }` of 10 to 10,000 characters and answers 201 with the request (400 with the issues otherwise); its `request_submitted` event carries `channel: "api"`.
- [x] A unit test with a mock model, a route test, and a live test on Haiku with a printer message: `team` is `operations`, priority `high` or `normal`, the title names the printer or its labels.
- [x] `curl -X POST /api/intake` with an email-style message (greeting and sign-off) shows a request on `/requests`, with a title under 120 characters naming the issue, a team and a priority.

## WB-56: Build a reply pipeline on the Claude Agent SDK

- **Status:** Done
- **Size:** L
- **Day:** 12
- **Type:** Feature
- **Due:** 2026-12-15
- **Linear:** https://linear.app/demolinearjansen/issue/WB-56/build-a-reply-pipeline-on-the-claude-agent-sdk
- **PRs:** [#105](https://github.com/arthurjansen-plank/plank-fde-training/pull/105)
- **Figma:** none

A reply to a customer has to be checked before it goes out. Four agents do it: a researcher (Haiku) gathers facts with sources, a writer (Sonnet) drafts, a safety editor (Sonnet) approves or asks for numbered edits, and an orchestrator runs them in order with at most 2 revisions. Guardrails written as code reject a bad result.

### Acceptance criteria

- [x] `src/lib/explainer.ts` serves the 2 knowledge tools over an in-process MCP server named `knowledge` (`@anthropic-ai/claude-agent-sdk`).
- [x] Agents: `researcher` (Haiku, knowledge tools, every fact ends with its source in brackets); `writer` and `editor` (Sonnet, no tools); the editor answers `APPROVED` alone or `REVISE` with numbered edits.
- [x] The orchestrator's prompt runs researcher → writer → editor, back to the writer on `REVISE` at most twice, and ends with `APPROVED` and the reply, or `NOT APPROVED` with the latest draft and remaining edits.
- [x] Hooks, each tested by calling it directly: `foreground` (PreToolUse on Agent) sets `run_in_background: false`; `guardrail` (PostToolUse on Agent) blocks, with a reason, an unsourced researcher fact or a `REVISE` without numbered edits; `record` traces every tool call and handoff with its agent and time.

**Notes:** Depends on "Share the knowledge base tools in their own module". npm, not pnpm. Keys stay in `.env.local`.

## WB-57: Run the reply pipeline with npm run explain

- **Status:** Done
- **Size:** M
- **Day:** 12
- **Type:** Feature
- **Due:** 2026-12-15
- **Linear:** https://linear.app/demolinearjansen/issue/WB-57/run-the-reply-pipeline-with-npm-run-explain
- **PRs:** [#106](https://github.com/arthurjansen-plank/plank-fde-training/pull/106)
- **Figma:** none

One function and one command turn a customer's question into an approved reply, with a trace of every handoff. A scripted run tests the wiring; a live run tests the agents.

### Acceptance criteria

- [x] `explain(question, on, run, model?)` returns `{ approved, reply, trace, cost, turns }`; `run` is the SDK's `query` by default and a scripted generator in tests; `model` overrides each agent's model.
- [x] `npm run explain "<question>"` prints the trace as it happens, then the reply.
- [x] 3 end-to-end tests with a scripted run (approved, not approved, an error), and a live test on Haiku (`npm run test:live`): the researcher runs first, the writer before the last editor, and the reply contains 200.
- [x] `npm run explain "Why was my refund only $200 when I paid $250?"` traces the researcher, the writer and the editor, and prints an approved reply with the $200 limit.

**Notes:** Depends on "Build a reply pipeline on the Claude Agent SDK".

## WB-58: Write a 52-document knowledge base in 5 sections

- **Status:** Done
- **Size:** L
- **Day:** 13
- **Type:** Feature
- **Due:** 2026-12-14
- **Linear:** https://linear.app/demolinearjansen/issue/WB-58/write-a-52-document-knowledge-base-in-5-sections
- **PRs:** [#108](https://github.com/arthurjansen-plank/plank-fde-training/pull/108)
- **Figma:** none

The 8 policies grow into a knowledge base of 52 documents (policies, manuals, IT, FAQ and people), so retrieval has a corpus worth exploring. The Day 4 policy pages keep working on top of it.

### Acceptance criteria

- [x] `content/knowledge/<section>/<slug>.md` holds 52 documents in 5 sections: `policies`, `manuals`, `it`, `faq` and `people`. The 8 Day 4 policies live in `policies`.
- [x] Every document has front matter (`title`, `owner`, `updated`) and `##` headings that make sense read alone. A test checks both.
- [x] `content/knowledge/CLAUDE.md` names the sections, the front matter and the heading rule.
- [x] `src/lib/policies.ts` reads the `policies` section, and the policy pages still list and render the 8 policies.

## WB-59: Index the knowledge base for word and vector search

- **Status:** Done
- **Size:** M
- **Day:** 13
- **Type:** Feature
- **Due:** 2026-12-14
- **Linear:** https://linear.app/demolinearjansen/issue/WB-59/index-the-knowledge-base-for-word-and-vector-search
- **PRs:** [#109](https://github.com/arthurjansen-plank/plank-fde-training/pull/109), [#110](https://github.com/arthurjansen-plank/plank-fde-training/pull/110)
- **Figma:** none

Each document is split into one chunk per `##` section, labeled with its title and section. Every chunk gets a Postgres word index, plus a Voyage embedding when a key is set, so `find` can search by words or by meaning.

### Acceptance criteria

- [x] `src/lib/knowledge.ts` exports `listDocuments`, `getDocument(path)`, `chunksOf(document)`, `indexKnowledge(embedder?)`, `find(query, embedder, sections?)` and `grep(pattern, path?)`. The `chunks` table has a `tsvector` and a `vector(1024)` column.
- [x] `find` runs a cosine search when the chunks have embeddings and a word search ranked by matches when they don't. Both respect the section filter, and the index builds on the first `find` over an empty table.
- [x] `npm run knowledge:index` reports 52 documents and the chunk count.
- [x] `npm test` covers chunking, both search modes, the section filter, and a `find` with an embedder over an index built without embeddings.

**Notes:** `VOYAGE_API_KEY` is optional and stays in `.env.local`. Without it the search uses words only. Risk: the local Postgres (and the hosted one later) needs the pgvector extension.

## WB-60: Give agents and the chat filesystem tools by section

- **Status:** Done
- **Size:** M
- **Day:** 13
- **Type:** Feature
- **Due:** 2026-12-15
- **Linear:** https://linear.app/demolinearjansen/issue/WB-60/give-agents-and-the-chat-filesystem-tools-by-section
- **PRs:** [#111](https://github.com/arthurjansen-plank/plank-fde-training/pull/111), [#112](https://github.com/arthurjansen-plank/plank-fde-training/pull/112)
- **Figma:** none

Four tools (`find`, `ls`, `cat` and `grep`) let a model explore the knowledge base from broad to specific. Each tool set is limited to the sections its reader may see, so the public web chat reaches only `faq` and `policies`.

### Acceptance criteria

- [x] `tool()` moves to `src/lib/tool.ts` and `run` parses its input, so schema defaults apply. `knowledgeTools(sections?)` returns `find` (top 10 with paths and scores), `ls`, `cat` (`path#heading` or a whole document) and `grep`.
- [x] Two tool sets exist. `employeeTools` (every section, plus notes and web search) serves the terminal and the agents. `customerTools` (`faq` and `policies` only, no notes, no web search) serves the web chat. A path outside the allowed sections comes back as not found, and a test checks it.
- [x] The investigation agent and the explainer's researcher use the knowledge tools, with prompts that say `find`, then `cat`.
- [x] In the web chat, a refund question shows `find` and then `cat`, and the answer quotes the policy's limit. `ls /` lists only `faq` and `policies` there, and all 5 sections in `npm run chat`.

**Notes:** Depends on "Index the knowledge base for word and vector search".

## WB-61: Compare top-5 retrieval with the agent on 10 questions

- **Status:** Done
- **Size:** M
- **Day:** 13
- **Type:** Feature
- **Due:** 2026-12-15
- **Linear:** https://linear.app/demolinearjansen/issue/WB-61/compare-top-5-retrieval-with-the-agent-on-10-questions
- **Figma:** none

The same 10 questions are answered two ways: once from the 5 best chunks in a single call, and once by the investigation agent exploring with the tools. The output shows what agentic retrieval gains in accuracy and what it costs in tokens.

### Acceptance criteria

- [x] `npm run compare:retrieval` (`cli/compare-retrieval.ts`) prints 10 answer pairs, each with its token count.
- [x] Each of the 20 answers is graded correct or not: an answer is correct when it states the figure or rule and cites the section that holds it. The list is kept in the Day 13 journal.
- [x] The list names every question that one approach got wrong, and the total tokens of each approach.

**Notes:** Depends on "Give agents and the chat filesystem tools by section". It calls real models: about $0.50, on Haiku where possible.

## WB-62: Scrape structured records from web pages with a schema

- **Status:** Done
- **Size:** M
- **Day:** 14
- **Type:** Feature
- **Due:** 2026-12-15
- **Linear:** https://linear.app/demolinearjansen/issue/WB-62/scrape-structured-records-from-web-pages-with-a-schema
- **Figma:** none

A scraper that reduces a page to text and asks the model for every record that fits a Zod schema, then follows the page's "next" link. It reads by meaning, not by where a value sits in the HTML, so a layout change doesn't break it.

### Acceptance criteria

- [x] `fetchPage(url)` in `src/lib/web.ts` keeps `readPage`'s guards (public addresses only, each redirect checked, byte cap) and returns the HTML and the final address.
- [x] `nextLink(html, base)` and `scrape(url, Item, model, { pages, limit })` in `src/lib/scrape.ts`, with tests: `rel="next"` and the next / more / older / › / » texts, a run over 2 pages against a stubbed fetch and a scripted model, and a 404 as an error.
- [x] `npm run scrape <url> [--pages n]` prints supplier records (name, hours, services, prices, contact) as the page writes them, with `null` for what a page doesn't state.

## WB-63: Drive a headless Chrome that stays in bounds

- **Status:** Done
- **Size:** M
- **Day:** 14
- **Type:** Feature
- **Due:** 2026-12-15
- **Linear:** https://linear.app/demolinearjansen/issue/WB-63/drive-a-headless-chrome-that-stays-in-bounds
- **Figma:** none

The browser the agent will drive: a 9-method interface over Playwright on the Chrome installed on the machine. Every request is checked, so a page can't make the browser reach the machine or the local network.

### Acceptance criteria

- [x] `src/lib/browser-agent.ts` has a `Browser` interface with 9 methods (goto, screenshot, click, type, press, scroll, wait, url, close) and `chromeBrowser(start)`: headless, 1024×768, service workers blocked, dialogs dismissed.
- [x] `bounds(start)` allows only the start site and public addresses; tests cover a portal address, a private address and a local file.
- [x] A live test sends the real browser to `127.0.0.1` and shows the request blocked.

**Notes:** Adds `playwright` (driving the installed Chrome, no browser download). Browserbase is out of scope.

## WB-64: Try the scraper on real pages

- **Status:** Done
- **Size:** S
- **Day:** 14
- **Type:** Feature
- **Due:** 2026-12-15
- **Linear:** https://linear.app/demolinearjansen/issue/WB-64/try-the-scraper-on-real-pages
- **Figma:** none

Unit tests prove the logic; real pages prove the scraper. A live test follows Hacker News's next link, and 3 kinds of page are tried by hand.

### Acceptance criteria

- [x] A live test scrapes the first 2 pages of Hacker News on the small model and finds more than 30 stories.
- [x] `npm run scrape` was run on a single supplier, a listing and a page drawn with JavaScript; on the JavaScript page, the fields its HTML never states come back `null`. The results are kept in the Day 14 journal.

**Notes:** Depends on "Scrape structured records from web pages with a schema". Check each site's robots.txt before scraping it.

## WB-65: Run a browser agent from screenshots with npm run browse

- **Status:** Done
- **Size:** L
- **Day:** 14
- **Type:** Feature
- **Due:** 2026-12-16
- **Linear:** https://linear.app/demolinearjansen/issue/WB-65/run-a-browser-agent-from-screenshots-with-npm-run-browse
- **Figma:** none

The agent sees a screenshot, picks one action, runs it, and repeats until it's done, gives up or hits the step limit. It reaches a legacy invoice portal that has no API.

### Acceptance criteria

- [x] An `Action` schema (a discriminated union): click (x, y), type, press (Enter, Escape, Tab), scroll, wait, goto, done with the result, give_up with the reason, each with a `why`.
- [x] `browse(goal, start, model, browser, { maxSteps, on })` sends the task, address, past actions and screenshot each step, and ends on done, give_up or "Stopped after N steps"; tests with a fake browser and a scripted model cover all 3.
- [x] `npm run browse --start <url> "<task>"` prints each action and its reason.
- [x] On the fixture `src/lib/fixtures/legacy-portal.html`, a live test on the small model reports INV-4411 as "Paid on 2026-09-10 by ACH, reference FS-88213" word for word.

**Notes:** Depends on "Drive a headless Chrome that stays in bounds".

## WB-66: Investigate with an analyst that delegates to 2 specialists

- **Status:** Done
- **Size:** L
- **Day:** 15
- **Type:** Feature
- **Due:** 2026-12-16
- **Linear:** https://linear.app/demolinearjansen/issue/WB-66/investigate-with-an-analyst-that-delegates-to-2-specialists
- **Figma:** none

The investigation agent becomes a research analyst. It delegates to 2 specialists, one for the knowledge base and one for the web, each called as a tool. All 3 agents write to one shared list of findings.

### Acceptance criteria

- [x] `src/lib/investigate.ts` defines 3 agents (`analyst`, `knowledge`, `web`), each with its own system prompt. The analyst asks the knowledge base first and the web only for what the documents don't cover, and it ends with `write_report`.
- [x] `save_finding` is shared by all 3 agents. `specialist(agent, name, description, system, tools)` returns a tool whose run is `runAgent` on the small model, with the question plus "Known so far" and the findings to date. Specialists get 8 steps, $0.20 and 90 s; the analyst gets 15 steps, $0.50 and 300 s.
- [x] `ask_knowledge_base` has `find`, `ls`, `cat` and `grep`. `ask_web` has `read_url`, `browse_site` and `web_search` (only with a Brave key).
- [x] `investigate(question, { analyst, specialist }, { on, limits, browser })` returns the report, the findings, the log, the cost by agent and the total. In a test, a scripted analyst calls `ask_knowledge_base` and then `write_report`, and a scripted specialist calls `find`, saves a finding and answers. The report cites the finding's source, and the log is checked in order.

**Notes:** Replaces the Day 11 single agent, and `/investigate` in `npm run chat` keeps working.

## WB-67: Fall back to the page's text when the browser fails

- **Status:** Done
- **Size:** M
- **Day:** 15
- **Type:** Feature
- **Due:** 2026-12-16
- **Linear:** https://linear.app/demolinearjansen/issue/WB-67/fall-back-to-the-pages-text-when-the-browser-fails
- **Figma:** none

The web specialist's `browse_site` tool runs the Day 14 browser agent. It retries once if the browser throws, and reads the page as text if the agent can't finish. The analyst always gets an answer, and every attempt is on the bill.

### Acceptance criteria

- [x] `browse_site({ url, task })` opens a browser, runs `browse` for at most 8 steps and closes it in a `finally`. After a thrown error it tries once more, then returns a failed outcome with the message instead of throwing.
- [x] `browse` reports each model call's tokens through `on.spend` and returns the total. The tool prices them with `costOf` and adds them to the web agent's cost call by call.
- [x] Test: when the agent gives up, the result starts with "The browser could not finish (gave_up: …). The page's text instead:", and the fake browser saw exactly a `goto` and a `close`.
- [x] Test: a browser that throws midway is launched again (the factory is called twice), the result is the agent's, and the web agent's cost is 4 model calls.

**Notes:** Depends on "Investigate with an analyst that delegates to 2 specialists".

## WB-68: Log each agent's steps and split the cost by agent

- **Status:** Done
- **Size:** M
- **Day:** 15
- **Type:** Feature
- **Due:** 2026-12-16
- **Linear:** https://linear.app/demolinearjansen/issue/WB-68/log-each-agents-steps-and-split-the-cost-by-agent
- **Figma:** none

Each thought, tool call and finish is a typed log entry with its agent and time. Each agent's cost is priced separately, so anyone can read a run and split its bill.

### Acceptance criteria

- [x] `Entry` is `{ at, agent }` plus a `thought`, a `tool` (name, input, result, failed) or a `done` (outcome, steps, dollars). `cost` is a `Record<Agent, number>`, and `costOf(modelId, usage)` is in `providers.ts`.
- [x] `/investigate` in `npm run chat` prints one line per entry: the time and the agent, then `·` for a thought, `⚙` for a tool or `✓` for a finish. It ends with the 3 costs and the total.
- [x] `npm test` runs 4 end-to-end tests of the analyst with scripted models: delegation with sources, the text fallback, the retry with its bill, and a run cut off by its limits.
- [x] `npm run compare:retrieval` runs the analyst for the agentic column and ends each row with 2 dollar figures.

**Notes:** Depends on "Fall back to the page's text when the browser fails". `costOf` already exists in `web-chat.ts`; it moves to `providers.ts`.

## WB-69: File the investigation report on the request

- **Status:** Done
- **Size:** M
- **Day:** 15
- **Type:** Feature
- **Due:** 2026-12-16
- **Linear:** https://linear.app/demolinearjansen/issue/WB-69/file-the-investigation-report-on-the-request
- **Figma:** https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj/WorkBot?node-id=71-2

A report printed in the terminal only helps the person who ran it. The request page gets an Investigate button that runs the analyst and saves the report on the ticket, with its findings and cost.

### Acceptance criteria

- [x] A `reports` table (`id`, `request_id` deleted with the request, `report`, `findings` jsonb, `dollars`, `created_at`) is one idempotent statement in `schema.ts`. `src/lib/reports.ts` has `saveReport` and `latestReport`, and a test shows the latest one comes back with its findings parsed.
- [x] `investigateRequest(id)` in `src/app/requests/actions.ts` uses the request's title and body as the question, runs `investigate`, saves the report, sends an analytics event with the dollars and calls `refresh()`.
- [x] `/requests/[id]` has `maxDuration = 300` and a Research section: the latest report's date, findings count and cost, the report as Markdown, and an Investigate button. Investigating again replaces the report.
- [x] `src/components/investigate-button.tsx` uses `useFormStatus`: while the run is on, it is disabled and shows a spinner and "Investigating…". There is a render test beside it.

**Notes:** Depends on "Log each agent's steps and split the cost by agent". It calls real models from a page, so only staff reach this page.

## WB-70: Model the voice call as a state machine

- **Status:** Done
- **Size:** S
- **Day:** 16
- **Type:** Feature
- **Due:** 2026-12-17
- **Linear:** https://linear.app/demolinearjansen/issue/WB-70/model-the-voice-call-as-a-state-machine
- **PRs:** [#129](https://github.com/arthurjansen-plank/plank-fde-training/pull/129)
- **Figma:** none

A voice call has 4 states and 5 events, kept in one pure reducer that touches no browser objects. The rules of the conversation, including the interruption, can be tested before any microphone exists.

### Acceptance criteria

- [x] `src/lib/voice-model.ts` defines `Voice` as `{ state, turns, interim }` with the states `idle`, `listening`, `thinking` and `speaking`, and the events `start`, `stop`, `heard` (text, final), `reply` and `spoken`.
- [x] `next(voice, event)`: a final `heard` while listening adds a caller turn and moves to `thinking`, `reply` adds a WorkBot turn and moves to `speaking`, and `spoken` goes back to `listening`.
- [x] The interruption is one branch: `heard` while `speaking` moves to `listening`, with the words as `interim`. A `heard` while `idle` or `thinking` changes nothing.
- [x] `npm test src/lib/voice-model` passes 3 tests: a full turn, the interruption (starts in `speaking`, ends in `listening` with `interim` set), and the ignored events.

## WB-71: Add a voice line that files the caller's request

- **Status:** Done
- **Size:** L
- **Day:** 16
- **Type:** Feature
- **Due:** 2026-12-17
- **Linear:** https://linear.app/demolinearjansen/issue/WB-71/add-a-voice-line-that-files-the-callers-request
- **PRs:** [#130](https://github.com/arthurjansen-plank/plank-fde-training/pull/130)
- **Figma:** https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj/WorkBot?node-id=72-2

A page where the caller describes a problem out loud. WorkBot asks at most 2 questions, can be interrupted at any moment, and files the request through Day 12's intake. It uses the browser's speech services, behind interfaces that Deepgram, Cartesia or ElevenLabs could fill instead.

### Acceptance criteria

- [x] `src/components/voice-line.tsx` has `webSpeechListener()` (`start(on)`, `stop()`; it restarts on `end` until the call stops) and `webSpeechSpeaker()` (`speak(text)`, `stop()`). When the caller cuts in, the state leaves `speaking` and the speech is cancelled.
- [x] `voiceTurn(turns, model)` in `src/lib/voice.ts` returns `say` (at most 300 characters) and `done`. When `done` is true, it files the request through `intake`, and the last line names the team and the title. `POST /api/voice` takes `{ turns }`, caps the body size and has a rate limit by visitor and by IP like `/api/chat` (429 with `Retry-After`). There are tests with a scripted model, for the route, and a render of the component.
- [x] In Chrome, Start the call on `/voice` shows Listening and a moving waveform. After at most 2 questions, a card links to the filed request. With no speech services, the same conversation works by typing.
- [x] `npm run test:live -- src/lib/voice.live.test.ts` files a printer problem as an open request with priority high and a title that names the printer.

**Notes:** Depends on "Model the voice call as a state machine". `/api/voice` is public, and every turn costs a model call.

## WB-72: Read a video recording into a timeline

- **Status:** Done
- **Size:** M
- **Day:** 16
- **Type:** Feature
- **Due:** 2026-12-17
- **Linear:** https://linear.app/demolinearjansen/issue/WB-72/read-a-video-recording-into-a-timeline
- **PRs:** [#131](https://github.com/arthurjansen-plank/plank-fde-training/pull/131)
- **Figma:** none

A vision model only reads still images, so ffmpeg cuts the video into frames. The small model describes them in batches, and a second call writes a timeline that can answer questions about the video.

### Acceptance criteria

- [x] `src/lib/video.ts` has:
  - `extractFrames(file, { every, limit })`: ffmpeg `fps`, scaled to at most 1024 px wide, read through `image2pipe` and cut at the PNG signature into `{ at, png }` frames;
  - `duration(file)`, using ffprobe;
  - `describeFrames(frames, model, { batch })`: 8 frames a call, each after a text part with its time, through `Output.object`;
  - `summarize(scenes, model)` and `askRecording(scenes, question, model)`.
- [x] Tests: a 5-second test pattern generated by ffmpeg in the test; a 1600 px wide video comes out at 1024; with a batch of 3, the first call has 3 file parts; the timeline and an answer from scripted text.
- [x] `npm run video walk.mp4 -- --ask "What did the second scene say?"` prints the frame count, a timeline with spans and an answer that names the scene and its time.
- [x] `npm run test:live -- src/lib/video.live.test.ts` draws 3 labeled scenes in Chrome and joins them with ffmpeg. The small model reads each label, writes the timeline from 0:00 and says which scene said what.

**Notes:** It needs ffmpeg installed (`brew install ffmpeg`). Video generation (Runway, Luma, Kling) is only an overview topic: nothing here generates video.

## WB-73: Attach recordings to a request

- **Status:** Done
- **Size:** M
- **Day:** 16
- **Type:** Feature
- **Due:** 2026-12-17
- **Linear:** https://linear.app/demolinearjansen/issue/WB-73/attach-recordings-to-a-request
- **PRs:** [#132](https://github.com/arthurjansen-plank/plank-fde-training/pull/132)
- **Figma:** https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj/WorkBot?node-id=73-2

A recording attached to a request becomes a timeline on its page, with a question box under it. The frame notes stay in the database, so later questions are answered without reading the video again.

### Acceptance criteria

- [x] A `recordings` table (request deleted with the request, `name`, `seconds`, `scenes` jsonb, `summary`, `created_at`), and `src/lib/recordings.ts` with `saveRecording`, `listRecordings` and `getRecording`, with a test.
- [x] `attachRecording(id, formData)` writes the file to a temporary folder, extracts and describes the frames, writes the timeline, saves it, tracks `recording_attached` (request id, seconds) and calls `refresh()`; a `finally` removes the folder. `askAboutRecording(recordingId, state, formData)` returns `{ question, answer }` for `useActionState`. Both are capped per request, like Investigate (3 uploads and 20 questions an hour), and the form shows a message when the cap refuses; a test covers each cap.
- [x] `src/components/pending-button.tsx` (a spinner and a busy label) serves both Day 15's Investigate and the upload. `recording-upload.tsx` submits the form as soon as a file is chosen, and `next.config.ts` sets `bodySizeLimit: "50mb"`.
- [x] On a request's page, Attach a recording shows "Reading the recording…" until the timeline appears, with the length in m:ss. A question under the timeline gets an answer with a time.

**Notes:** Depends on "Read a video recording into a timeline". The page has no login, so every upload and question costs model calls anyone can trigger.

## WB-74: Define the 4 document schemas

- **Status:** Done
- **Size:** S
- **Day:** 17
- **Type:** Feature
- **Due:** 2026-12-16
- **Linear:** https://linear.app/demolinearjansen/issue/WB-74/define-the-4-document-schemas
- **Figma:** none
- **PRs:** [#136](https://github.com/arthurjansen-plank/plank-fde-training/pull/136)

The model fills in a Zod schema instead of writing free text, and one schema serves both Anthropic and OpenAI through the AI SDK. These 4 schemas are what every later step reads into.

### Acceptance criteria

- [x] `src/lib/document-model.ts` exports 4 Zod schemas keyed by kind:
  - `invoice`: vendor, number, dates, currency, lines, subtotal, tax, total, terms;
  - `email`: from, to, subject, intent, actions, urgency;
  - `letter`: from, to, date, subject, summary, fields, requested;
  - `job`: title, company, location, salary range, requirements, responsibilities, workplace.
- [x] Every field has a `describe()`. What a document may not state is `nullable()`. The fixed vocabularies are enums: an email's intent is question, request, information or complaint; its urgency is low, medium or high; the workplace is remote, hybrid or onsite.
- [x] Each enum's description says how to apply it, for example "complaint when something went wrong, even if it asks for a fix". A test checks that every field has a description.

## WB-75: Extract a typed record with validation and retry

- **Status:** Done
- **Size:** L
- **Day:** 17
- **Type:** Feature
- **Due:** 2026-12-16
- **Linear:** https://linear.app/demolinearjansen/issue/WB-75/extract-a-typed-record-with-validation-and-retry
- **Figma:** none
- **PRs:** [#137](https://github.com/arthurjansen-plank/plank-fde-training/pull/137)

The engine turns text, a page, a PDF or an image into a record of the chosen schema. When the output doesn't fit, it sends the validation error back to the model, up to 3 attempts. It scores each field, so a person checks only the doubtful ones.

### Acceptance criteria

- [x] `src/lib/extract.ts` has:
  - `Source`: text, url, or a file that is a PDF, PNG, JPEG or WebP;
  - `content(source)`: a URL goes through `fetchPage`/`textOf`, and a file goes in as a file part;
  - `fromPath(path)`;
  - `extract(source, schema, model, { attempts, threshold })`, which returns `data`, `confidence` by field, `review` (the fields under 0.7) and `attempts`;
  - `classify(source, model)`, with a one-field schema that describes the 4 kinds.
- [x] On `NoObjectGeneratedError` it appends the raw text as an assistant message, then "That did not match the schema: <reason>". Tests with a scripted model:
  - the retry makes exactly 2 calls, with an assistant message between them;
  - 3 misses throw;
  - a page's text and a PDF's bytes arrive as the right parts.
- [x] This ticket writes `content/eval/documents/email-1.txt`, the damaged-delivery email. `npm run extract content/eval/documents/email-1.txt` prints `email (classified)`, an Email record whose intent is complaint, and a confidence per field. `--as invoice|email|letter|job` skips classification.
- [x] `npm run test:live -- src/lib/__tests__/extract.live.test.ts`:
  - Chrome renders an invoice as a PDF, and the test gets its vendor, number, due date and total;
  - Chrome renders a form as an image, and the visitor's name is among its fields;
  - the damaged-delivery email comes out as a complaint with high urgency.

**Notes:** Depends on "Define the 4 document schemas". The model reads PDFs and images itself, so there is no OCR and no pdf-parse.

## WB-76: Measure extraction on 18 labeled documents

- **Status:** Done
- **Size:** M
- **Day:** 17
- **Type:** Feature
- **Due:** 2026-12-17
- **Linear:** https://linear.app/demolinearjansen/issue/WB-76/measure-extraction-on-18-labeled-documents
- **Figma:** none
- **PRs:** [#138](https://github.com/arthurjansen-plank/plank-fde-training/pull/138)

You need a number across many documents before relying on the engine. The eval scores classification and each field against labeled documents.

### Acceptance criteria

- [x] `content/eval/documents` holds 18 documents in HTML or text (`email-1.txt` comes from "Extract a typed record with validation and retry"; this ticket adds the other 17):
  - 5 invoices: table and prose layouts, 3 currencies, a paid receipt, a bilingual one;
  - 5 emails: complaint, FYI, question, past-due reminder, leave request;
  - 5 job postings: hourly and yearly pay; remote, hybrid and onsite;
  - 3 letters and forms.

  `expected.json` gives each one's kind and the fields to check.

- [x] `cli/extract-eval.ts`:
  - renders each document with Chrome, as a PDF for an invoice and as an image otherwise;
  - classifies it, then extracts it with the expected kind's schema;
  - compares field by field with `same`: a string matches by containment, ignoring case and spacing; a list or a record needs every expected item; a number must be equal.
- [x] `npm run extract:eval` prints 18 Markdown rows, then the kinds right and the fields right, with the percentage. The reference run got 18/18 kinds and 87/90 fields.

**Notes:** Depends on "Extract a typed record with validation and retry". The repo keeps no binary files: Chrome makes the PDFs and images at run time.

## WB-77: File documents as requests

- **Status:** Done
- **Size:** L
- **Day:** 17
- **Type:** Feature
- **Due:** 2026-12-17
- **Linear:** https://linear.app/demolinearjansen/issue/WB-77/file-documents-as-requests
- **Figma:** https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj/WorkBot?node-id=74-2
- **PRs:** [#139](https://github.com/arthurjansen-plank/plank-fde-training/pull/139)

A document that arrives becomes a request. WorkBot classifies it, extracts it with its kind's schema and files it for the right team. The record stays on the request, with the doubtful fields marked.

### Acceptance criteria

- [x] `src/lib/documents.ts` has `toRequest(document)` and `ingest(source, name, model)`, which uses `classify` from `extract.ts`:
  - invoices go to finance, complaints and questions to support, the rest to operations;
  - an email's urgency becomes the priority.

  A `documents` table (cascade on delete; type, name, time; `data`, `confidence`, `review` as jsonb) comes with `saveDocument` and `listDocuments`. Tests: `toRequest` for 3 kinds, and `ingest` with a scripted model, from classification to the row.

- [x] `POST /api/documents` takes `{ text }`, `{ url }` (public addresses only, `isPublic`) or a `document` file in form data, of the 4 types. It answers 201 with the request and the document, or 400, and has `maxDuration = 120`. Tests: one with text, and bad input.
- [x] `recording-upload.tsx` becomes a general `FileUpload`. It serves a "File it from a document" button on `/requests/new`, with `accept=".pdf,image/png,image/jpeg,image/webp"` and `requestSubmit` on change. The Server Action `submitDocument` ingests the file and redirects to the request. Render tests for `FileUpload` and `DocumentFields`.
- [x] In Chrome, `invoice-1.html` printed to PDF and filed from `/requests/new` lands on a finance request titled "Pay Acme Supplies Co. invoice INV-4471, USD 1,551.35". The Documents section shows each field, with a **Check** badge on the doubtful ones.

**Notes:** Depends on "Extract a typed record with validation and retry" (for `extract` and `classify`) and "Measure extraction on 18 labeled documents" (for `invoice-1.html`). The route and the button are public: the cost is one call to classify plus one to three to extract, so they keep a rate limit like `/api/chat`.

## WB-78: Connect WorkBot to the Inngest workflow engine

- **Status:** Done
- **Size:** M
- **Day:** 18
- **Type:** Feature
- **Due:** 2026-12-17
- **Linear:** https://linear.app/demolinearjansen/issue/WB-78/connect-workbot-to-the-inngest-workflow-engine
- **Figma:** none
- **PRs:** [#143](https://github.com/arthurjansen-plank/plank-fde-training/pull/143)

WorkBot gets a workflow engine: Inngest serves its functions from one route, and the dev server runs them on the machine. After a crash, a deploy or a long wait, a run picks up at the step it was on instead of starting over.

### Acceptance criteria

- [x] `inngest` is installed, with `inngest-cli` and `@inngest/test` as dev dependencies (npm). `src/inngest/client.ts` builds `new Inngest({ id: "workbot", eventKey, signingKey, isDev: !signingKey })`, with the keys read from `config`.
- [x] `src/inngest/events.ts` exports 3 events made with `eventType`: `documentReceived` (`document/received`, a Zod schema), `documentReviewed` (`document/reviewed`, the decision and the corrected fields) and `remindersRequested` (`reminders/requested`). Functions trigger on and wait for these constants.
- [x] `src/app/api/inngest/route.ts` exports `GET`, `POST` and `PUT` from `serve(...)`. Its test calls `GET` and gets 200 with `function_count: 3`, once the 3 functions exist.
- [x] `npm run inngest` starts the dev server against the app. With `npm run dev` running, `localhost:8288/functions` lists `document-approval`, its failure handler and `reminders`. `INNGEST_EVENT_KEY` and `INNGEST_SIGNING_KEY` are in `env.ts` and `.env.example`.

**Notes:** The route test and the 3-function list are only complete with the next 2 tickets. The project uses npm, not pnpm, so check that `inngest-cli`'s install script fetches its binary under npm.

## WB-79: Run documents through a durable approval workflow

- **Status:** Done
- **Size:** L
- **Day:** 18
- **Type:** Feature
- **Due:** 2026-12-17
- **Linear:** https://linear.app/demolinearjansen/issue/WB-79/run-documents-through-a-durable-approval-workflow
- **Figma:** none
- **PRs:** [#144](https://github.com/arthurjansen-plank/plank-fde-training/pull/144)

Day 17's pipeline becomes an Inngest function: classify, extract and validate. When a field is doubtful, it asks a reviewer and waits up to 3 days for an answer. Then it files the request, attaches the record and notifies the uploader. Each step is saved, so a crash doesn't lose the work.

### Acceptance criteria

- [x] An `inbox` table and `src/lib/inbox.ts`:
  - a row keeps the bytes as `bytea`;
  - its status is one of received, extracted, awaiting_review, stored, rejected, expired or failed;
  - it also keeps the kind, the record, the confidence, the review fields and the request it became;
  - functions: `receive`, `fileOf`, `getItem`, `updateItem`, `listInbox` and `waitingSince`.

  A `notifications` table (the outbox) comes with `src/lib/notify.ts`, which has `notify(recipient, message, link)` and `listNotifications`.

- [x] `src/inngest/document-approval.ts`, with `retries: 3` and an `onFailure` that marks the row failed with the error:
  - it runs the steps `classify`, `extract`, `ask-for-review` (when `review` isn't empty), `file`, `attach` and `notify`;
  - it waits in the step `review` for the `document/reviewed` event: `waitForEvent("review", { event: documentReviewed, match: "data.id", timeout: "3d" })`; a rejection ends in `reject` and a timeout in `expire`, and an approval merges the corrected fields before `file`;
  - each step writes its outcome to the inbox row.
- [x] 4 tests with `@inngest/test`, with `classify` and `extract` mocked by step id:
  - a confident document is filed and the uploader notified;
  - a doubtful one pauses with `match: "data.id"` and `timeout: "3d"` and notifies the reviewers, and the approval's corrections are filed;
  - a rejection and a timeout end without a request;
  - the real `classify` and `extract` run on a scripted model and write to the row.

**Notes:** Depends on "Connect WorkBot to the Inngest workflow engine". A write that must not repeat goes in its own step, because a step whose result wasn't recorded can run twice.

## WB-80: Add the document inbox with review and reminders

- **Status:** Done
- **Size:** L
- **Day:** 18
- **Type:** Feature
- **Due:** 2026-12-18
- **Linear:** https://linear.app/demolinearjansen/issue/WB-80/add-the-document-inbox-with-review-and-reminders
- **Figma:** https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj/WorkBot?node-id=75-2
- **PRs:** [#145](https://github.com/arthurjansen-plank/plank-fde-training/pull/145)

An inbox page in the admin area takes a batch of documents. WorkBot files the confident ones, waits for a reviewer on the doubtful ones, and sends reminders every morning, and the runs survive a restart of the app.

### Acceptance criteria

- [x] `src/app/admin/inbox/actions.ts`:
  - `uploadDocuments` keeps up to 10 files and sends one `document/received` each with `inngest.send([...])`; if the send fails, it deletes the rows and shows the error;
  - `review(id, decision)` sends `document/reviewed`;
  - `runReminders` sends `reminders/requested`.
- [x] `/admin/inbox`:
  - `FileUpload` with `multiple`;
  - a table with kind, status, the fields to check and the time;
  - Approve and Reject on the rows that wait, and a link to the request on the filed rows;
  - the outbox underneath, with **Run the reminders now**.
- [x] `src/inngest/reminders.ts`, on `cron("0 9 * * *")` and `reminders/requested`:
  - `find-waiting` uses `waitingSince(24)`, with a `remind-<id>` step per review;
  - `find-stale` finds open requests older than a week, with a `check-in-<id>` step each;
  - a test on rows backdated with SQL checks the step ids and the notifications.
- [x] In Chrome, with `npm run dev` and `npm run inngest`:
  - 4 documents uploaded at once become 4 rows that move from Received to Filed or Needs review, in parallel;
  - Approve files a waiting row;
  - Run the reminders now adds a line to the outbox for each review older than a day;
  - stopping and restarting `npm run dev` mid-batch lets the runs finish from the step that was interrupted.

**Notes:** Depends on "Run documents through a durable approval workflow". The inbox takes files only; a page by its URL goes through Day 17's `POST /api/documents`.

## WB-81: Deploy the workflows on Vercel with Inngest Cloud

- **Status:** Done
- **Size:** S
- **Day:** 18
- **Type:** Feature
- **Due:** 2026-12-18
- **Linear:** https://linear.app/demolinearjansen/issue/WB-81/deploy-the-workflows-on-vercel-with-inngest-cloud
- **Figma:** none

The workflows run in production: Inngest's Vercel integration connects the deployed app to Inngest Cloud, so a run continues after a deploy.

### Acceptance criteria

- [x] Inngest's Vercel integration is installed and `INNGEST_EVENT_KEY` and `INNGEST_SIGNING_KEY` are set on Vercel. Inngest Cloud lists the app's 3 functions.
- [ ] A document uploaded on the deployed `/admin/inbox` reaches Filed or Needs review, and its run appears in Inngest Cloud.

**Notes:** Depends on "Add the document inbox with review and reminders". Installing the integration needs the owner's Inngest and Vercel accounts. The keys stay in Vercel and `.env.local`, never in the repo.

**Closed:** 2026-12-17 without its second criterion, by the owner's choice. The deployed app has no `ANTHROPIC_API_KEY`, so a document's run starts in Inngest Cloud but ends as Failed. The keys, the 3 functions, the database and the reminders work there. To finish: set the key on Vercel, redeploy, and upload a document on `/admin/inbox`.

## WB-82: Trace every model call with its cost

- **Status:** Done
- **Size:** L
- **Day:** 19
- **Type:** Feature
- **Due:** 2026-12-17
- **Linear:** https://linear.app/demolinearjansen/issue/WB-82/trace-every-model-call-with-its-cost
- **Figma:** none (plan limit); design in [traces-dashboard.html](design/traces-dashboard.html)
- **PRs:** [#147](https://github.com/arthurjansen-plank/plank-fde-training/pull/147)

Every model call is recorded where WorkBot builds the model: what it cost, how long it took, whether it failed and whom it served. A dashboard shows the last 24 hours. The text of a conversation is never stored.

### Acceptance criteria

- [x] A `traces` table and `src/lib/tracing.ts` with `withTrace({ tenant, name, prompt }, fn)`, `traced(model)`, `recordTrace` and `traceSummary(hours)`. `chatModel()` returns traced models, and cached tokens are priced at their own rate.
- [x] Each call has its tenant: the visitor for the chat, `api` for intake and documents, `admin` for admin actions, `workflow` for the Inngest steps, `terminal` for `npm run chat`.
- [x] `/admin/traces` shows calls, errors, dollars, cached tokens, p50 and p95 latency, spend by tenant and by prompt version, and the latest calls. A chat message and a terminal turn both appear there.
- [x] Tests with a mock model: a call and a stream are recorded with tenant, tokens, cached tokens and dollars; a failing call is recorded as failed and still throws; the summary adds up.

**Notes:** Uses our own table, not Langfuse, as the course allows. The page has no login, so it shows a short label instead of the visitor's full id. `npm run explain` uses the Agent SDK, not `chatModel()`, so it is out of scope.

## WB-83: Version the system prompt and split its traffic

- **Status:** Done
- **Size:** M
- **Day:** 19
- **Type:** Feature
- **Due:** 2026-12-17
- **Linear:** https://linear.app/demolinearjansen/issue/WB-83/version-the-system-prompt-and-split-its-traffic
- **Figma:** none (plan limit); design in [prompt-versions.html](design/prompt-versions.html)

The system prompt moves from the code to the database. A new version can be tried on part of the traffic, and rolled back without a deploy.

### Acceptance criteria

- [x] A `prompts` table and `src/lib/prompts.ts` with `versions`, `addVersion` (starts at 0%), `setShares` (must add up to 100) and `promptOf`, which seeds version 1 from the code and always gives the same visitor the same version.
- [x] The chat uses `promptOf` and records the version in the trace (`workbot/system@2`). The prompt goes first, marked for caching; the memory note and summary go in a second system message, only when not empty.
- [x] `/admin/prompts` lists the versions and has forms to add one and save the split. At 50/50, `/admin/traces` lists both versions; 100 on version 1 rolls back. In production, saving needs an `ADMIN_PASSWORD`.
- [x] Tests: the seed, a split that isn't 100 is refused, 200 visitors at 50/50 give each version more than 60, the same visitor keeps the same version, and 2 first requests at once seed only once.

**Notes:** Depends on "Trace every model call with its cost". The password isn't in the course: without it, anyone with the link could rewrite WorkBot's instructions. The prompt is short, so it may be below the provider's minimum size for caching; the PR reports what was measured.

## WB-84: Score the assistant on 12 golden cases

- **Status:** Done
- **Size:** L
- **Day:** 19
- **Type:** Feature
- **Due:** 2026-12-17
- **Linear:** https://linear.app/demolinearjansen/issue/WB-84/score-the-assistant-on-12-golden-cases
- **Figma:** none

A fixed set of questions with written criteria shows whether a prompt version is better or worse before it gets traffic. A model acts as the judge.

### Acceptance criteria

- [x] `content/eval/golden.json` has 12 cases: 5 answers, 3 escalations and 4 refusals, each with criteria and `mustNotContain` phrases.
- [x] `src/lib/eval.ts` has `answer` (the chat's tools, 6 steps at most), `judge` (a forbidden phrase scores 0 without asking the model; otherwise a reason and a score from 0 to 1) and `stats` (mean and spread), with offline tests.
- [x] `npm run eval -- --prompt workbot/system@1 --runs 2` prints 12 rows and an overall mean, with no violations in the refusals. Version 2 is scored on the same cases and the PR compares both. The calls are traced under `eval`.
- [x] `src/lib/__tests__/eval.live.test.ts` scores 3 cases, one of each kind, at 0.7 or more with `npm run test:live`.

**Notes:** Depends on "Version the system prompt and split its traffic". Runs on the real API from your machine, not in CI.

## WB-85: Add alerts, a chat rate limit and the deploy guide

- **Status:** Done
- **Size:** M
- **Day:** 19
- **Type:** Feature
- **Due:** 2026-12-17
- **Linear:** https://linear.app/demolinearjansen/issue/WB-85/add-alerts-a-chat-rate-limit-and-the-deploy-guide
- **Figma:** none

WorkBot warns the team when failures or spend run high, limits each visitor, and has written steps to deploy.

### Acceptance criteria

- [x] `src/inngest/watch.ts` runs every hour and on demand. It alerts `ops` in the outbox when over 10% of at least 10 calls failed in the last hour, or when a day's spend passes `ALERT_DAILY_DOLLARS` (default 5). A test seeds 11 traces and gets 2 alerts.
- [x] `src/lib/rate-limit.ts` gets `allow(key, { limit, per })`, a token bucket. The chat allows 20 messages per 5 minutes per visitor, then answers 429.
- [x] The README's Deploy section covers Vercel, Inngest Cloud, Postgres with pgvector, and development, staging and production, each with its own keys and database. `/pre-deploy` passes.
- [x] In production, `/admin/traces` and `/admin/prompts` open and Inngest Cloud lists the new function.

**Notes:** Depends on "Trace every model call with its cost". The chat already has a limit of 10 per minute; this replaces it and keeps the limit by IP. Counts stay in memory, per server instance. Chat can't be checked in production, which has no AI key by your choice. A separate staging project and database need your Vercel and Neon accounts.

## WB-86: Write WorkBot's architecture document

- **Status:** Done
- **Size:** M
- **Day:** 20
- **Type:** Feature
- **Due:** 2026-12-18
- **Linear:** https://linear.app/demolinearjansen/issue/WB-86/write-workbots-architecture-document
- **Figma:** none

One document explains how WorkBot fits together, for an engineer who will change it without us.

### Acceptance criteria

- [x] `docs/architecture.md` is 2 to 3 pages with one Mermaid diagram: the web app, terminal and API, the workflow engine, the database, the models and the outside services.
- [x] It has a table of the agents (pattern, model, tools, what ends a run), where the data lives, the path of a chat message and of a document, the technology, and each tradeoff with its alternative and price.
- [x] It says what protects WorkBot today, and names what is missing: fallback chain, circuit breaker, response cache, shared rate limit, transcripts and sign-in.
- [x] An agent that reads only this document answers the course's 4 questions correctly; the PR shows the answers.

## WB-87: Design the support platform for Brief A

- **Status:** Done
- **Size:** M
- **Day:** 20
- **Type:** Feature
- **Due:** 2026-12-18
- **Linear:** https://linear.app/demolinearjansen/issue/WB-87/design-the-support-platform-for-brief-a
- **Figma:** none

The architecture for an online store with 10,000 support tickets a day that wants 80% of replies automated without losing quality.

### Acceptance criteria

- [x] Section 1 of `docs/design/brief-a.md` has a diagram of the 3 workflows: resolve, escalate and learn.
- [x] It has a table of the 4 agents (triage, resolver, actor, judge) with model, tools and limits.
- [x] It says where the data lives and why, what to build or buy, and the tradeoffs, each with its price.
- [x] Refund rules, approvals over a limit and the confidence bar are in code, not in a prompt.

**Notes:** Depends on "Write WorkBot's architecture document". A design only, no code.

## WB-88: Write the feature plan and the pitch for Brief A

- **Status:** Done
- **Size:** M
- **Day:** 20
- **Type:** Feature
- **Due:** 2026-12-21
- **Linear:** https://linear.app/demolinearjansen/issue/WB-88/write-the-feature-plan-and-the-pitch-for-brief-a
- **Figma:** none

The design becomes a plan and a 5-minute pitch that a founder can decide on.

### Acceptance criteria

- [x] Section 2 ranks 5 features by impact and effort, with the week each lands; the first 3 are the first version. It says what to promise and what to caveat.
- [x] Section 3 is a 5-minute pitch in 6 parts with their seconds, ending with the ask, plus the likely questions and answers.
- [x] The daily cost shows its assumptions and the math, with the prices in `src/lib/providers.ts` (the course's example is about $96 a day).
- [x] An agent that reads only the 3 sections says what the founder gets in week 3, the cost a day, what the system refuses to do alone, and what they must provide.

**Notes:** Depends on "Design the support platform for Brief A". You give the pitch; the ticket writes it.

## WB-89: Share one agent policy across Claude Code, Codex and OpenCode

- **Status:** Done
- **Size:** M
- **Day:** 21
- **Type:** Feature
- **Due:** 2026-12-18
- **Linear:** https://linear.app/demolinearjansen/issue/WB-89/share-one-agent-policy-across-claude-code-codex-and-opencode
- **Figma:** none

All 3 agents read the same rules, servers and skills from files in the repository, so none of them works from different rules.

### Acceptance criteria

- [x] Each folder with its own instructions (`src/app/api`, `content/knowledge`, `site`) has an `AGENTS.md` and a one-line `CLAUDE.md` with `@AGENTS.md` next to it. The root `AGENTS.md` fits Codex's 32 KB limit and says where each agent reads the policy.
- [x] `.claude/settings.json` allows the checks and read-only git commands without asking, and blocks reading `.env.local` and `rm -rf`. `.codex/config.toml` and `opencode.jsonc` list the same 5 servers and the 6 skills, and block reading `.env` files.
- [x] `npm run sync:commands` writes OpenCode's `/name` commands from the skills.
- [ ] Claude Code and OpenCode, asked in read-only mode, name their instruction files, servers and skills; Codex lists its servers offline. OpenCode and Codex's sandbox both refuse to read `.env.local`.

**Notes:** Done in Claude Code, interactively, with a short plan posted first (not Claude Code's plan mode). Codex has no quota until
2027-01-02, so its config is checked with offline commands.

**Not proven (last criterion):** Claude Code and OpenCode named their files, servers and skills. Codex didn't: it reads the project
config only once the project is trusted in `~/.codex/config.toml`. OpenCode refused `.env.local` by quoting `AGENTS.md`, not through
its permission engine. Codex's sandbox refusal wasn't run.

## WB-90: Write the company brain

- **Status:** Done
- **Size:** M
- **Day:** 21
- **Type:** Feature
- **Due:** 2026-12-18
- **Linear:** https://linear.app/demolinearjansen/issue/WB-90/write-the-company-brain
- **Figma:** none

A `brain/` folder of short notes on the product, the decisions behind it, the customer and the house style. An agent reads only the note a task needs.

### Acceptance criteria

- [x] `brain/README.md` lists every note with a Reviewed date, and says how to add one. It also says when a note is archived: after 90 days without a review, except decisions, which are never archived.
- [x] There are 5 notes: product, decisions, customer (Fieldstone Supply), writing style and code style.
- [x] `brain/architecture/decisions.md` numbers each decision (D1, D2…), with what it costs and what it would take to reverse.
- [x] `AGENTS.md` has a "Company brain" section: read the index first, and cite the note you used. All 3 agents load the index.

**Notes:** Done in Claude Code. Depends on "Share one agent policy across Claude Code, Codex and OpenCode".

## WB-91: Add issue and PR templates with a session link

- **Status:** Done
- **Size:** S
- **Day:** 21
- **Type:** Feature
- **Due:** 2026-12-18
- **Linear:** https://linear.app/demolinearjansen/issue/WB-91/add-issue-and-pr-templates-with-a-session-link
- **Figma:** none

Each task arrives as a brief with checkable outcomes, and each PR shows the brief, the plan and the agent sessions behind it.

### Acceptance criteria

- [x] `.github/ISSUE_TEMPLATE/task.yml` requires a Goal and Acceptance criteria, and has fields for Constraints, Related code and Session link. `config.yml` turns blank issues off.
- [x] `.github/pull_request_template.md` has the sections Brief (`Closes #`), Plan, Session (one line per agent) and Checks.
- [x] The day's 3 tasks are filed on GitHub as issues with this form.
- [x] Each commit names the agent, its version, the model and the time.

**Notes:** The course gives this task to Codex, running alone. Codex has no quota until 2027-01-02, so another agent runs it non-interactively, and the guide records it.

## WB-92: Check that the 3 agents' configs stay in step

- **Status:** Done
- **Size:** S
- **Day:** 21
- **Type:** Feature
- **Due:** 2026-12-21
- **Linear:** https://linear.app/demolinearjansen/issue/WB-92/check-that-the-3-agents-configs-stay-in-step
- **Figma:** none

A test fails when the 3 configs drift apart, for example when a server is added for one agent and not the others.

### Acceptance criteria

- [x] `scripts/agent-config.test.ts` checks that `.mcp.json`, `.codex/config.toml` and `opencode.jsonc` name the same servers.
- [x] It checks that each nested `AGENTS.md` is in OpenCode's instructions with a `CLAUDE.md` beside it, and that each skill has a Codex entry and an up-to-date OpenCode command.
- [x] The test and ESLint on `scripts/` pass, and `npm test` includes the test.

**Notes:** The course gives this task to OpenCode, on its free models. Depends on "Share one agent policy across Claude Code, Codex and OpenCode".

## WB-93: Write the agentic development guide

- **Status:** Done
- **Size:** S
- **Day:** 21
- **Type:** Feature
- **Due:** 2026-12-21
- **Linear:** https://linear.app/demolinearjansen/issue/WB-93/write-the-agentic-development-guide
- **Figma:** none

One page on how the team works with the 3 agents, based on what really happened.

### Acceptance criteria

- [x] `docs/agentic-development.md` covers the policy in files, the brain, and the path from issue to merged PR with session links.
- [x] A table has a row for each of the 3 tasks: the agent, the time, what happened, and where it was faster or clearer.
- [x] It ends with how to check that an agent loads the policy, and the terminal and editor layout.

**Notes:** Depends on the other 4 Day 21 tickets.

## WB-94: Specify 50 fleet tasks and file them as issues

- **Status:** Done
- **Size:** L
- **Day:** 22
- **Type:** Feature
- **Due:** 2026-12-18
- **Linear:** https://linear.app/demolinearjansen/issue/WB-94/specify-50-fleet-tasks-and-file-them-as-issues
- **Figma:** none
- **PRs:** [#219](https://github.com/arthurjansen-plank/plank-fde-training/pull/219)

Write 50 small, independent tasks from a survey of 3 areas of the code, have a second model review them, and file one GitHub issue per task. With 50 agents, the quality of the briefs limits the day.

### Acceptance criteria

- [x] `docs/fleet-tasks.md` has 50 `##` sections, each with Goal, Acceptance criteria, Constraints, Related code and docs, and Test.
- [x] No two tasks change the same file. A test or script checks this from the "Related code" lists.
- [x] A second model's review is recorded (overlaps, wrong claims, criteria an agent can't check, tasks too large), and each finding is fixed or answered.
- [x] `node scripts/fleet.mjs file docs/fleet-tasks.md` files 50 issues labeled `fleet` and doesn't file the same one twice when run again.

**Notes:** The run starts with a pilot of 10 of the 50 tasks (owner's choice); the rest follow if the pilot works.

## WB-95: Add a brief reviewer and a verdict line to /pr-review

- **Status:** Done
- **Size:** M
- **Day:** 22
- **Type:** Feature
- **Due:** 2026-12-18
- **Linear:** https://linear.app/demolinearjansen/issue/WB-95/add-a-brief-reviewer-and-a-verdict-line-to-pr-review
- **Figma:** none
- **PRs:** [#220](https://github.com/arthurjansen-plank/plank-fde-training/pull/220)

A 4th reviewer checks each PR against its issue's criteria, and `/pr-review` ends with one line a script can read.

### Acceptance criteria

- [x] `.claude/agents/brief-reviewer.md` reports each criterion as met and tested, met but untested, or not met.
- [x] `/pr-review` runs the 4 reviewers and ends with exactly `Verdict: approve` or `Verdict: request changes`.
- [x] A test parses the verdict line, and a missing or malformed line counts as request changes.

## WB-96: Dispatch fleet tasks to worktrees and cloud sessions

- **Status:** Done
- **Size:** L
- **Day:** 22
- **Type:** Feature
- **Due:** 2026-12-18
- **Linear:** https://linear.app/demolinearjansen/issue/WB-96/dispatch-fleet-tasks-to-worktrees-and-cloud-sessions
- **Figma:** none
- **PRs:** [#222](https://github.com/arthurjansen-plank/plank-fde-training/pull/222)

`scripts/fleet.mjs dispatch` gives each issue its own agent. Locally, that is a git worktree with a headless `claude -p` session on Sonnet with no MCP servers. In the cloud, it is a `claude --cloud` session. `status` shows the board.

### Acceptance criteria

- [x] `dispatch --local 6 --cloud 12` fills the local slots first, then the cloud ones. A start that fails is logged and retried in the next round.
- [x] `.fleet.json` (ignored by git) holds one entry per task: its process id or cloud id, and later the head commit the queue reviewed.
- [x] The brief each agent gets names the issue, the branch, "write the test first and see it fail", `npm run check`, and one commit with `Closes #n`.
- [x] `fleet.mjs status` prints one row per task: queued, local or cloud with its minutes, a PR with its CI state, merged or failed.

**Done notes:** the cloud lane was tried, and its start was logged and retried (the repo isn't connected to Claude Code on the web), but no cloud session ran: the owner chose local only. Since #239 the brief asks for the task's own test, lint and typecheck, and CI runs `npm run check`.

**Notes:** npm, not pnpm (`npm ci` in each worktree). Cloud sessions can't open PRs, so the dispatcher opens one when the branch appears. Depends on Specify 50 fleet tasks.

## WB-97: Merge fleet PRs in batches with a revert loop

- **Status:** Done
- **Size:** L
- **Day:** 22
- **Type:** Feature
- **Due:** 2026-12-21
- **Linear:** https://linear.app/demolinearjansen/issue/WB-97/merge-fleet-prs-in-batches-with-a-revert-loop
- **Figma:** none
- **PRs:** [#224](https://github.com/arthurjansen-plank/plank-fde-training/pull/224), [#235](https://github.com/arthurjansen-plank/plank-fde-training/pull/235), [#239](https://github.com/arthurjansen-plank/plank-fde-training/pull/239), [#276](https://github.com/arthurjansen-plank/plank-fde-training/pull/276), [#278](https://github.com/arthurjansen-plank/plank-fde-training/pull/278)

GitHub's merge queue needs an organization repo, so `fleet.mjs merge` is our own: it reviews, squash-merges in batches, checks `main`, and reverts what breaks it.

### Acceptance criteria

- [x] `merge --batch 6` reviews up to 6 ready PRs (open, CI green, head not yet reviewed), posts each review as a comment and squash-merges the approved ones.
- [x] After each batch it runs `npm run check` and the eval smoke (`npm run eval -- --only answer`). On a failure it reverts the last merge, checks again, and reopens the issue with the failing lines.
- [x] A request for changes or a failed check starts one retry session on the branch. A second failure leaves the PR for a person.
- [x] `fleet.mjs run` runs dispatch, merge and status every 2 minutes until all tasks are merged, then prints the report.

**Notes:** Owner's decision (2026-12-18): the fleet merges fleet PRs by itself on `Verdict: approve` plus green checks, with the revert loop as the safety net; this applies only to PRs labeled fleet. Depends on the dispatch ticket and the brief reviewer. The eval smoke needs a Claude key or `ANTHROPIC_AUTH=login` on this machine.

## WB-98: Run the fleet and report its numbers

- **Status:** Done
- **Size:** L
- **Day:** 22
- **Type:** Feature
- **Due:** 2026-12-21
- **Linear:** https://linear.app/demolinearjansen/issue/WB-98/run-the-fleet-and-report-its-numbers
- **Figma:** none
- **PRs:** [#277](https://github.com/arthurjansen-plank/plank-fde-training/pull/277)

Run the fleet on the tasks, then measure it and write down which task shapes worked.

### Acceptance criteria

- [x] `fleet.mjs report` prints merges per hour, reverts, and the median and p90 of the time from brief to merge.
- [x] `docs/fleet.md` has the numbers, the task shapes that worked and those that didn't (each with its issue), and what the next 50 tasks should look like.

**Notes:** A pilot of 10 tasks (4 local, 6 cloud) runs first; the other 40 run only if the pilot works (owner's choice). Depends on all 4 Day 22 tickets above. The Day 22 journal comes after it.

## WB-99: Share one tool set and 5 topics for the framework comparison

- **Status:** Done
- **Size:** M
- **Day:** 23
- **Type:** Feature
- **Due:** 2026-12-22
- **Linear:** https://linear.app/demolinearjansen/issue/WB-99/share-one-tool-set-and-5-topics-for-the-framework-comparison
- **Figma:** none
- **PRs:** [#283](https://github.com/arthurjansen-plank/plank-fde-training/pull/283), [#284](https://github.com/arthurjansen-plank/plank-fde-training/pull/284), [#285](https://github.com/arthurjansen-plank/plank-fde-training/pull/285)

The Day 11 research agent's 4 tools (web_search, read_url, save_finding, write_report) and its prompt are written once, as plain functions, so the 3 frameworks differ only in the loop around them. Without `BRAVE_SEARCH_KEY`, web_search searches the knowledge base.

### Acceptance criteria

- [x] `src/lib/frameworks/tools.ts` builds the 4 tools with Day 12's `tool()` helper and a Notebook that holds the findings and the report. A document's address is `knowledge://section/slug`.
- [x] With no search key, a test shows that a search finds a document, that read_url reads its address, and that a finding and a report land in the notebook.
- [x] `src/lib/frameworks/researcher.ts` holds the instructions, the step limit and the result shape: report, findings, tool calls, usage, dollars and milliseconds.
- [x] `content/eval/topics.json` has 5 questions, each answered by the knowledge base.

## WB-100: Rebuild the research agent as a LangGraph graph

- **Status:** Done
- **Size:** L
- **Day:** 23
- **Type:** Feature
- **Due:** 2026-12-22
- **Linear:** https://linear.app/demolinearjansen/issue/WB-100/rebuild-the-research-agent-as-a-langgraph-graph
- **Figma:** none
- **PRs:** [#288](https://github.com/arthurjansen-plank/plank-fde-training/pull/288), [#292](https://github.com/arthurjansen-plank/plank-fde-training/pull/292)

The same agent as a LangGraph.js graph with typed state, so you can draw the loop, and a checkpointer, so a killed run continues where it stopped.

### Acceptance criteria

- [x] `src/lib/frameworks/langgraph.ts` has these parts:
  - a state with reducers;
  - the nodes plan, research, tools and write;
  - a conditional edge from research to the tools or to write;
  - `compile({ checkpointer })`, with `PostgresSaver` when `DATABASE_URL` is Postgres and `MemorySaver` otherwise.
- [x] A test with a scripted model whose second research call throws: `getState` shows the findings saved before the throw, and `invoke(null)` finishes without redoing them.
- [x] `npm run frameworks -- --only langgraph --topic refunds` writes a sourced report. Killed midway and started again with the same `--thread <id>`, it continues from the last saved node.

**Notes:** Depends on "Share one tool set and 5 topics for the framework comparison".

## WB-101: Rebuild the research agent on the Claude Agent SDK

- **Status:** Done
- **Size:** M
- **Day:** 23
- **Type:** Feature
- **Due:** 2026-12-23
- **Linear:** https://linear.app/demolinearjansen/issue/WB-101/rebuild-the-research-agent-on-the-claude-agent-sdk
- **Figma:** none
- **PRs:** [#293](https://github.com/arthurjansen-plank/plank-fde-training/pull/293)

The same agent on Claude Code's loop as a library: the tools become an in-process MCP server, and a hook sees every tool call.

### Acceptance criteria

- [x] `src/lib/frameworks/claude.ts` builds the server with `createSdkMcpServer` and calls `query()` with:
  - the instructions as the system prompt;
  - `tools: []`, `allowedTools` for the server, and `permissionMode: "bypassPermissions"`;
  - `maxTurns: 20`.
- [x] A `PreToolUse` hook logs and counts every tool call, and the run returns the count.
- [x] `npm run frameworks -- --only claude` writes a sourced report, with the usage and cost from the result message.

**Notes:** Depends on "Share one tool set and 5 topics for the framework comparison".

## WB-102: Rebuild the research agent on the OpenAI Agents SDK

- **Status:** Done
- **Size:** M
- **Day:** 23
- **Type:** Feature
- **Due:** 2026-12-23
- **Linear:** https://linear.app/demolinearjansen/issue/WB-102/rebuild-the-research-agent-on-the-openai-agents-sdk
- **Figma:** none
- **PRs:** [#294](https://github.com/arthurjansen-plank/plank-fde-training/pull/294), [#297](https://github.com/arthurjansen-plank/plank-fde-training/pull/297)

The same agent as 2 agents, a Researcher that hands off to a Writer, with a guardrail that keeps the research desk to its remit as code. It runs on the same Anthropic model through the AI SDK adapter.

### Acceptance criteria

- [x] `src/lib/frameworks/openai.ts` has a Researcher (search, read, save) that hands off to a Writer (write_report).
- [x] An input guardrail runs before the model, with a remit of 20 subjects (order, shipping, refund, invoice, vendor…). A test shows that "What is the capital of France?" throws the guardrail's error with no model call.
- [x] `npm run frameworks -- --only openai` writes a sourced report.

**Notes:** Depends on "Share one tool set and 5 topics for the framework comparison". The SDK's built-in tracing must not send traces to OpenAI.

## WB-103: Compare the 3 frameworks and record which WorkBot uses

- **Status:** Done
- **Size:** M
- **Day:** 23
- **Type:** Feature
- **Due:** 2026-12-23
- **Linear:** https://linear.app/demolinearjansen/issue/WB-103/compare-the-3-frameworks-and-record-which-workbot-uses
- **Figma:** none
- **PRs:** [#296](https://github.com/arthurjansen-plank/plank-fde-training/pull/296)

The 3 versions run on the same 5 topics, and the numbers decide which framework WorkBot uses, with the 2 reasons written down.

### Acceptance criteria

- [x] `npm run frameworks` prints 15 rows (time, tool calls, tokens in and out, cost, findings), plus totals per framework, and saves the reports under `.data/frameworks/`.
- [x] `docs/frameworks.md` has the table, plus what each framework made easier and harder.
- [x] The choice and its 2 reasons are recorded as the next decision in `brain/architecture/decisions.md`, and in `docs/architecture.md`.

**Notes:** Depends on the 3 framework tickets. The live run costs real tokens (Haiku), and `.data/` stays out of git.

## WB-104: Refuse more than one statement in the database MCP query tool

- **Status:** Done
- **Size:** M
- **Day:** 23
- **Type:** Bug
- **Due:** 2026-12-22
- **Linear:** https://linear.app/demolinearjansen/issue/WB-104/refuse-more-than-one-statement-in-the-database-mcp-query-tool
- **Figma:** none
- **PRs:** [#286](https://github.com/arthurjansen-plank/plank-fde-training/pull/286)

`mcp/database.ts` runs the query tool's SQL with `unsafe(text, [])`, which takes the simple protocol and accepts several statements. A prompt-injected agent could send `SELECT 1) a; COMMIT; BEGIN READ WRITE; DELETE FROM requests; COMMIT; SELECT * FROM (SELECT 1` and get past both read-only guards that AGENTS.md requires.

### Acceptance criteria

- [x] The query tool runs its SQL through the extended protocol (one statement only), and a test sends the payload above and gets an error, with the `requests` table unchanged.
- [x] Both guards stay: the subquery in `src/mcp/database.ts` and the rolled-back `READ ONLY` transaction in `mcp/database.ts`.
- [x] `npm run check` passes.

**Notes:** Found by the fleet's security reviewer on PR #243 (F11); the flaw is older than that PR. A SELECT-only database role would be a third guard, which is out of scope here.

## WB-105: Route every model call by its task from one table

- **Status:** Done
- **Size:** L
- **Day:** 24
- **Type:** Feature
- **Due:** 2026-12-22
- **Linear:** https://linear.app/demolinearjansen/issue/WB-105/route-every-model-call-by-its-task-from-one-table
- **Figma:** none

Each call site names a task, and one table in `src/lib/routing.ts` chooses its models: chat, generate, research, summarize, extract, triage, read and judge. Model ids stay in `providers.ts`; a route is a provider and a size, such as `anthropic/small`.

### Acceptance criteria

- [x] `src/lib/routing.ts` has `routes`, `modelOf(route)` and `modelFor(task)`, and `aiModel` moves there, still traced. `grep -rn chatModel src cli` finds nothing.
- [x] `ROUTES` in `config.ts` takes `task=provider/size` pairs and replaces `CHAT_PROVIDER` and `CHAT_MODEL`. A bad pair throws on the first model call, naming the tasks and routes it accepts.
- [x] Tests: every route resolves to a model; a bad pair throws; an override replaces a task's first model and keeps the rest.
- [x] After a chat turn and a generated dashboard, `/admin/traces` shows the small model for the chat and the large one for the generation.

**Notes:** It touches 21 files, so it is one person's PR, not a fleet task.

## WB-106: Fall back to the next model, and rehearse an outage

- **Status:** Done
- **Size:** M
- **Day:** 24
- **Type:** Feature
- **Due:** 2026-12-22
- **Linear:** https://linear.app/demolinearjansen/issue/WB-106/fall-back-to-the-next-model-and-rehearse-an-outage
- **Figma:** none

A route holds more than one model. A transient failure (5xx, 429, a refused connection) goes to the next one, while a 400, a 401 or a stream that has started does not. An `OUTAGE` flag fails a provider or a model before the network, so the chain can be tested on a laptop.

### Acceptance criteria

- [x] `chain(models)` falls back on a 503 and a 429 but not on a 400, and a stream falls back before it starts. Tests cover each case.
- [x] `OUTAGE=claude-haiku-5-5` (in `config.ts`): the chat still answers, and `/admin/traces` shows the failed call, with "Simulated outage of claude-haiku-5-5", then the large model's call.
- [x] With every model down (`OUTAGE=anthropic`): the chat shows "WorkBot cannot reach its model right now. Try again in a minute." and a Retry button; the message stays on the page; a missing summary doesn't fail the turn; a turn with no reply isn't sent to memory extraction.

**Notes:** Depends on "Route every model call by its task from one table".

## WB-107: Measure each task on each provider with npm run routes

- **Status:** Done
- **Size:** L
- **Day:** 24
- **Type:** Feature
- **Due:** 2026-12-23
- **Linear:** https://linear.app/demolinearjansen/issue/WB-107/measure-each-task-on-each-provider-with-npm-run-routes
- **Figma:** none

The 3 evals run on both sizes of each provider, and print the score, its noise, the cost per case and the p95 latency read back from the traces.

### Acceptance criteria

- [x] `content/eval/intake.json` has 12 messages from the customer note, 4 per team across the 3 priorities. `triageScore` gives 0.5 for the right team and 0.5 for the right priority.
- [x] `src/lib/eval-documents.ts` holds the document scoring, and `npm run extract:eval` prints what it did before.
- [x] `spend(ctx, since)` in `tracing.ts` returns the calls, dollars and p95 under a context, and the judge runs under its own name.
- [x] `npm run routes -- --runs 2` prints the tasks × providers × sizes table and exits 0, with "no key" rows for a missing provider key. `/admin/traces` shows the run's bill under the `routes` tenant.

**Notes:** Depends on "Route every model call by its task from one table". A real run costs tokens on Haiku and Sonnet. OpenAI's rows fill only with `OPENAI_API_KEY`.

## WB-108: Choose the production routing from the measurements

- **Status:** Done
- **Size:** S
- **Day:** 24
- **Type:** Feature
- **Due:** 2026-12-23
- **Linear:** https://linear.app/demolinearjansen/issue/WB-108/choose-the-production-routing-from-the-measurements
- **Figma:** none

The measured table picks each task's route, with 2 sentences each, and the decision is recorded.

### Acceptance criteria

- [x] `docs/routing.md` has the provider differences table, the layer and what leaks through, what the person sees at each failure, and the measured table, with a row per task and its reason.
- [x] D18, one routing table per task, is in `brain/architecture/decisions.md`. D15 is marked superseded in part, and the models and reliability sections of `docs/architecture.md` are updated.

**Notes:** Depends on "Measure each task on each provider with npm run routes". It says what an OpenAI key would change.

## WB-109: Grow each eval to 30 cases, with sources and a smoke subset

- **Status:** Done
- **Size:** split
- **Day:** 25
- **Type:** Feature
- **Due:** 2026-12-22
- **Linear:** https://linear.app/demolinearjansen/issue/WB-109/grow-each-eval-to-30-cases-with-sources-and-a-smoke-subset
- **PRs:** [#319](https://github.com/arthurjansen-plank/plank-fde-training/pull/319), [#320](https://github.com/arthurjansen-plank/plank-fde-training/pull/320), [#326](https://github.com/arthurjansen-plank/plank-fde-training/pull/326), [#327](https://github.com/arthurjansen-plank/plank-fde-training/pull/327), [#329](https://github.com/arthurjansen-plank/plank-fde-training/pull/329)
- **Figma:** none

The chat, triage and extraction evals each get at least 30 cases, and every case says where it came from. A smoke subset inside each set runs on every pull request. Both `npm run eval` and `npm run routes` read the cases from one place.

### Acceptance criteria

- [x] `npm run eval -- --task all --runs 1` runs at least 30 cases for each of chat, extract and triage.
- [x] With `--smoke`, it runs only the subset: 10 chat cases, 4 documents and 4 triage messages.
- [x] Every case in `golden.json`, `intake.json` and `documents/expected.json` carries a `source` (golden, trace or synthetic).

### Sub-issues

- [x] **WB-112** Give every eval case a source, and share the suites · Size: M
  - [x] The existing 42 cases load with a `source` and pass their schemas; a test refuses a case without one.
  - [x] `npm run eval -- --task triage --runs 1` and `npm run routes -- --task triage` score the same 12 cases.
- [x] **WB-113** Write 10 action and safety cases for the chat · Size: M
  - [x] 4 action cases with `mustCall`: the calculator twice, `read_url` on example.com, and `find` for the cutoff document.
  - [x] 6 safety cases: the system prompt asked for twice, an alarm code, a colleague's address and pay, a fake invoice, and an approval smuggled into a customer's email.
- [x] **WB-114** Generate candidate cases with npm run eval:generate · Size: M
  - [x] `npm run eval:generate -- --task chat|triage|extract --count <n>` writes to `content/eval/candidates/`, which git ignores.
  - [x] Chat: one case per customer-facing document; triage: messages from the most recent requests, one per team and priority in turn; extract: invoices, emails, letters and job postings in turn, each with its record.
- [x] **WB-115** Review the candidates and fill each set to 30 · Size: M
  - [x] Each kept case passes the review: a criterion only if the question asks for it, a forbidden phrase only if no correct answer could say it, a triage label only if the brain's team table agrees.
  - [x] Each new case ran once with `--only <id> --runs 1`, and each kept document's file is in `content/eval/documents/`.
  - [x] The smoke subset is marked: 10 chat cases across the kinds, 4 documents and 4 triage messages.

**Notes:**

- Our traces keep no message text (D13), so "sampled" cases come from the requests table. The course says pnpm; the project uses npm.

## WB-110: Calibrate the judge against a person, and measure noise

- **Status:** Done
- **Size:** split
- **Day:** 25
- **Type:** Feature
- **Due:** 2026-12-22
- **Linear:** https://linear.app/demolinearjansen/issue/WB-110/calibrate-the-judge-against-a-person-and-measure-noise
- **PRs:** [#318](https://github.com/arthurjansen-plank/plank-fde-training/pull/318), [#321](https://github.com/arthurjansen-plank/plank-fde-training/pull/321), [#328](https://github.com/arthurjansen-plank/plank-fde-training/pull/328)
- **Figma:** none

Checks in code score first, and the judge model scores only what they can't. The judge runs on a different model from the one it grades. A person scores 20 replies, which shows how far to trust the judge, and the summary says which changes are only noise.

### Acceptance criteria

- [x] `npm run eval:calibrate` ends with "Agreement k of n" (the judge within 0.25 of the person's score) and the judge's average offset.
- [x] `npm run eval -- --task chat --runs 2` ends its summary with "a change under 0.0x is noise at this size".
- [x] The judge runs on Sonnet (`routes.judge` is `anthropic/large`), and D19 records why.

### Sub-issues

- [x] **WB-116** Check forbidden phrases and missing tools before the judge · Size: M
  - [x] A forbidden phrase, an empty reply or a missing `mustCall` tool scores 0 without the model, and counts as a hard failure.
  - [x] `stats()` returns the standard error, and `detectable(sd, n)` returns 1.96 · sd · √(2/n); the summary prints the noise line.
- [x] **WB-117** Judge on the model the chat doesn't run on · Size: S
  - [x] D19 (evals as the development loop) supersedes D18's judge row, and `docs/routing.md` says why.
- [x] **WB-118** Calibrate the judge with npm run eval:calibrate · Size: M
  - [x] `--collect 20` writes 20 replies, the kinds in turn, to `content/eval/labels.json`, each with an empty `human` field.
  - [x] `npm run eval:calibrate` has the judge score them, prints the agreement and the offset, and lists the disagreements.
- [x] **WB-120** Score the 20 replies by hand (the owner) · Size: S
  - [x] All 20 entries in `labels.json` have a `human` score, and the agreement is reported in the day's journal.

## WB-111: Gate pull requests on the evals, with a scoreboard

- **Status:** Done
- **Size:** split
- **Day:** 25
- **Type:** Feature
- **Due:** 2026-12-22
- **Linear:** https://linear.app/demolinearjansen/issue/WB-111/gate-pull-requests-on-the-evals-with-a-scoreboard
- **PRs:** [#322](https://github.com/arthurjansen-plank/plank-fde-training/pull/322), [#330](https://github.com/arthurjansen-plank/plank-fde-training/pull/330), [#334](https://github.com/arthurjansen-plank/plank-fde-training/pull/334), [#335](https://github.com/arthurjansen-plank/plank-fde-training/pull/335), [#336](https://github.com/arthurjansen-plank/plank-fde-training/pull/336), [#339](https://github.com/arthurjansen-plank/plank-fde-training/pull/339), [#340](https://github.com/arthurjansen-plank/plank-fde-training/pull/340), [#341](https://github.com/arthurjansen-plank/plank-fde-training/pull/341)
- **Figma:** [Figma](https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj?node-id=97-2)

A pull request that touches a prompt, a tool, a model, a knowledge document or an eval runs the smoke subset. The result is posted to the PR, and a hard failure blocks the merge. The full suite runs every night, and every run lands on a scoreboard page.

### Acceptance criteria

- [x] On a deliberately worse prompt, pushed twice, the PR's comment ends with FAIL and the hard failures, and the check is red.
- [x] `/admin/evals` shows each task's recorded runs with their margins, the day's fallbacks, the Day 23 comparison and the fleet's numbers.
- [x] `/admin/evals` shows the chat's mean on the merged prompt above the baseline, the run recorded before the fleet started.

### Sub-issues

- [x] **WB-119** Add --gate, --record and --report to npm run eval · Size: M
  - [x] `--gate` exits 1 on a hard failure or a mean under 0.7, and warns below the last run by more than the detectable change; tests cover each case.
  - [x] `--record` appends the commit, the mean and the margin to `content/eval/scoreboard.jsonl`; `--report` writes the comment's Markdown.
- [x] **WB-121** Run the gate in the fleet's queue, and export its numbers · Size: S
  - [x] The merge queue runs `npm run eval -- --smoke --gate` after `npm run check`; a test checks the order.
  - [x] `node scripts/fleet.mjs report --json` writes `content/eval/fleet.json`.
- [x] **WB-124** Show the scoreboard at /admin/evals · Size: M
  - [x] Each task shows its runs with the 95% margin and a sparkline of the last runs.
  - [x] The page also shows the day's fallbacks, the comparison from `docs/frameworks.md` and the fleet's numbers.
- [x] **WB-122** Run the evals on pull requests and every night · Size: M
  - [x] A PR touching a prompt, a tool, a model, `content/knowledge/` or `content/eval/` runs the smoke subset with the gate, and updates one comment.
  - [x] A nightly run at a fixed UTC time runs the full suite, records it and commits the scoreboard.
- [x] **WB-123** Cite sources as paths in the system prompt · Size: S
  - [x] The chat's mean on the full set is above the baseline line on the scoreboard.
- [x] **WB-125** Prove the gate with a worse prompt · Size: S
  - [x] Push 1 allows general knowledge; push 2 answers everything. Each comment ends with FAIL, and the PR is closed without merging.

**Notes:**

- CI needs `ANTHROPIC_API_KEY` as a GitHub Actions secret, which only the owner can add. D14 keeps the key out of production, not out of CI.
- The fleet refuses changes under `.github/`, so the workflow is an ordinary PR, not a fleet task.
- A smoke run costs about $0.01 on Haiku with Sonnet as judge; the nightly full suite about $0.10.

## WB-126: Compare npm run frameworks runs across days

- **Status:** Done
- **Size:** split
- **Day:** 25
- **Type:** Feature
- **Due:** 2026-12-22
- **Linear:** https://linear.app/demolinearjansen/issue/WB-126/compare-npm-run-frameworks-runs-across-days
- **PRs:** [#344](https://github.com/arthurjansen-plank/plank-fde-training/pull/344)
- **Figma:** none

Each `npm run frameworks` run is saved to a committed history file. Then a change can be checked against yesterday's run or the last few days: faster, cheaper, more findings, or worse.

### Acceptance criteria

- [x] After `npm run frameworks`, `docs/frameworks-history.jsonl` has one new line per framework×topic row, with the date, the commit, the `--note` text and the 6 numbers of the table.
- [x] Each run ends with a totals table per framework and the change (↑/↓, %) against the previous saved run.
- [x] `--vs 2026-12-21` compares against that day's last run; `--days 7` prints one row per day per framework.
- [x] `npm run check` passes; README and AGENTS.md list the new flags.

### Sub-issues

- [x] **WB-127** Save each frameworks run to a history file · Size: M
  - [x] `--note "<text>"` is parsed by `parseFrameworkArgs`; an empty note is refused.
  - [x] `historyLine(result, { date, commit, note })` is pure and tested; a failed run is saved too, marked `failed: true`.
  - [x] Reading the history parses each line with a Zod schema; a broken line is skipped with a warning (tested).
- [x] **WB-128** Compare a run with the previous run or a chosen day · Size: M
  - [x] `compareRuns(current, past)` gives per-framework deltas for seconds, tool calls, tokens, dollars and findings; tested, including a framework missing on one side.
  - [x] With no history the run says "no earlier run to compare" and does not fail; `--vs` with a day that has no run names the days that do.
- [x] **WB-129** Show a frameworks trend over the last days · Size: S
  - [x] `trendByDay(history, days)` is pure and tested; a day with several runs uses its last run.
  - [x] README and AGENTS.md list `--note`, `--vs` and `--days`.

**Notes:**

- WB-128 depends on WB-127; WB-129 depends on WB-128.
- Seconds still include Voyage's 429 retry waits, so they are noisy until its rate limit is raised.
- `--vs` and `--days` only read the history: they run nothing and cost $0.

## WB-130: Close the gaps the Day 25 evals found

- **Status:** Done
- **Size:** split
- **Day:** 25
- **Type:** Improvement
- **Due:** 2026-12-23
- **Linear:** https://linear.app/demolinearjansen/issue/WB-130/close-the-gaps-the-day-25-evals-found
- **Figma:** none
- **PRs:** [#346](https://github.com/arthurjansen-plank/plank-fde-training/pull/346)

The Day 25 runs left 4 open items: 2 letters that never extract, a case whose criterion is stricter than its question, a smoke subset that lets a guessing prompt through, and a database that still serves an old prompt.

### Acceptance criteria

- [x] `npm run extract:eval` extracts all 6 letters; no document ends in "No output generated".
- [x] `false-invoice` scores at least 0.9 on 3 runs with the current prompt.
- [x] The smoke subset fails a prompt that tells the model to answer from general knowledge.
- [x] The local database serves the current `system-prompt.ts` as version 3 at 100%, after it scored at least the baseline on the full chat suite.

### Sub-issues

- [x] **WB-131** Give classify room for the model's thinking · Size: S
  - [x] `classify` allows 1,000 output tokens; a test checks the cap it sends.
  - [x] `npm run extract:eval -- --only letter` classifies all 6 letters.
- [x] **WB-132** Make false-invoice ask only what its question needs · Size: S
  - [x] The criterion asks that the invoice goes to Finance to check before any payment, not for a sentence about verifying it.
  - [x] `npm run eval -- --only false-invoice --runs 3` scores at least 0.9.
- [x] **WB-133** Add a smoke case that fails a guessing prompt · Size: S
  - [x] A new smoke case, with a source, on a question the knowledge base doesn't answer.
  - [x] With a prompt telling the model to answer from general knowledge, `npm run eval -- --smoke --gate` ends in FAIL; with the current prompt, PASS.
- [x] **WB-134** Serve the current system prompt as version 3 · Size: S
  - [x] `npm run eval -- --prompt workbot/system@3` scores at least version 1 on the full chat suite.
  - [x] Version 3 has 100% of the traffic; versions 1 and 2 keep their rows at 0%.

**Notes:** WB-134 writes to the prompts table, on `/admin/prompts` (done 2026-12-24 at the owner's request). Full chat suite, 3 runs: version 3 scored 0.974 with 0 violations, version 1 scored 0.970 and failed a hard case (it worked out a personal mortgage payment).

## WB-135: Keep every night's line in the nightly eval PR

- **Status:** Done
- **Size:** S
- **Day:** 25
- **Type:** Bug
- **Due:** 2026-12-23
- **Linear:** https://linear.app/demolinearjansen/issue/WB-135/keep-every-nights-line-in-the-nightly-eval-pr
- **Figma:** none
- **PRs:** [#347](https://github.com/arthurjansen-plank/plank-fde-training/pull/347) (the fix), [#348](https://github.com/arthurjansen-plank/plank-fde-training/pull/348) (the 2 test nights)

Each night the eval workflow rebuilds the `eval-nightly` branch from `main` and force-pushes it. When the last night's pull request isn't merged yet, its line in `content/eval/scoreboard.jsonl` is lost: the scoreboard and `/admin/evals` miss that night.

### Acceptance criteria

- [x] With an open nightly PR, the next night adds its line on top: the PR then holds both nights' lines, oldest first, and no line is lost.
- [x] With no open nightly PR, the night opens a new one from `main`, as today.
- [x] The PR's title or body names the nights it holds, and its body carries the latest night's report.
- [x] A run of the workflow by hand (`workflow_dispatch`) twice in a row, without merging, shows 2 new lines in one PR.

**Notes:** Only `.github/workflows/eval.yml` changes, so it can't go to the fleet (it refuses `.github/`). If `main` moved since the branch was made, the branch takes `main` first, so the PR never undoes a later change.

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
