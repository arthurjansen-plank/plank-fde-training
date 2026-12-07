# WorkBot backlog

A copy of the WorkBot tickets from Linear (team **WB**, project
**FDE-Project-Demo**), so a Claude Code session can read a ticket without
Linear access. Linear is the source of truth: when a ticket changes there,
update it here in the same pull request.

Each ticket is one `##` section, headed by its ID. Read one by its path:

- Link: `docs/backlog.md#wb-3-landing-page`
- Shell: `sed -n '/^## WB-3:/,/^## WB-/p' docs/backlog.md`

Sizes: **S** is under an hour, **M** is 2 to 4 hours. Screens link their
Figma frame, Figma's name for the design of one screen.

| ID                                                                        | Title                                                       | Status | Size | Figma                     |
| ------------------------------------------------------------------------- | ----------------------------------------------------------- | ------ | ---- | ------------------------- |
| [WB-1](#wb-1-health-endpoint-apihealth)                                   | Health endpoint (/api/health)                               | Done   | S    | none (API only)           |
| [WB-2](#wb-2-config-module-environment--short-commit)                     | Config module: environment + short commit                   | Done   | S    | none (no UI)              |
| [WB-3](#wb-3-landing-page)                                                | Landing page                                                | Done   | S    | [Landing page][f-landing] |
| [WB-4](#wb-4-settings-page-with-environment-badge-and-vercel-deployments) | Settings page with environment badge and Vercel deployments | Done   | S    | [Settings][f-settings]    |

## WB-1: Health endpoint (/api/health)

- **Status:** Done
- **Size:** S
- **Labels:** Feature
- **Linear:** https://linear.app/demolinearjansen/issue/WB-1/health-endpoint-apihealth
- **PRs:** [#1](https://github.com/arthurjansen-plank/plank-fde-training/pull/1) (tests in [#25](https://github.com/arthurjansen-plank/plank-fde-training/pull/25))
- **Figma:** none (API only)

An endpoint that says whether WorkBot is up and which commit is deployed.

### Acceptance criteria

- [x] `GET /api/health` answers 200 with JSON `{ "status": "ok", "commit": "<short sha>" }`.
- [x] The response has `Cache-Control: no-store` and runs on every request (`await connection()`), not prerendered at build time.
- [x] The route makes no database or network calls, so it fails only when the app is down.
- [x] A Vitest test covers the response body and that the route runs on each request.

## WB-2: Config module: environment + short commit

- **Status:** Done
- **Size:** S
- **Linear:** https://linear.app/demolinearjansen/issue/WB-2/config-module-environment-short-commit
- **PRs:** [#2](https://github.com/arthurjansen-plank/plank-fde-training/pull/2)
- **Figma:** none (no UI)

One typed `config` object that the app reads its settings from.

### Acceptance criteria

- [x] `src/lib/config.ts` exports a typed `config`, built only from `env` in `src/lib/env.ts`; nothing else reads `process.env`.
- [x] `config.environment` is `production` or `preview` from `VERCEL_ENV`, otherwise `test` or `development` from `NODE_ENV`.
- [x] `config.deployment.commit` is the deployed commit SHA cut to 7 characters, or `local` when no SHA is set.
- [x] `/api/health` reads the commit from `config`, and every variable is listed in `.env.example`.

## WB-3: Landing page

- **Status:** Done
- **Size:** S
- **Labels:** Feature
- **Linear:** https://linear.app/demolinearjansen/issue/WB-3/landing-page
- **PRs:** [#3](https://github.com/arthurjansen-plank/plank-fde-training/pull/3)
- **Figma:** [Landing page][f-landing]

The home page at `/` that explains what WorkBot is.

### Acceptance criteria

- [x] `/` shows the site header, a headline and a short description of WorkBot as an enterprise workflow platform.
- [x] The app name comes from `config.app.name`, not hard-coded text.
- [x] The page has an "Open settings" button to `/settings` and a "Health check" button to `/api/health`.
- [x] The page is a Server Component styled with Tailwind and shadcn/ui, and it works on mobile and desktop widths.

## WB-4: Settings page with environment badge and Vercel deployments

- **Status:** Done
- **Size:** S
- **Labels:** Feature
- **Linear:** https://linear.app/demolinearjansen/issue/WB-4/settings-page-with-environment-badge-and-vercel-deployments
- **PRs:** [#1](https://github.com/arthurjansen-plank/plank-fde-training/pull/1), [#4](https://github.com/arthurjansen-plank/plank-fde-training/pull/4)
- **Figma:** [Settings][f-settings]

A `/settings` page that shows where this deployment runs and lists recent
Vercel deployments.

### Acceptance criteria

- [x] `/settings` shows the current environment as a badge (production, preview, development or test) and the short commit.
- [x] Deployments are fetched from the Vercel API on each request and split into "In progress" and recent, with state, branch, commit and age.
- [x] When `VERCEL_TOKEN` or `VERCEL_PROJECT_ID` is missing, the page explains which variables to set instead of failing; an API error shows a message.
- [x] A refresh button reloads the deployment list.

[f-landing]: https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj/WorkBot?node-id=4-2
[f-settings]: https://www.figma.com/design/f1Og57W0Il0KdG7yInJsuj/WorkBot?node-id=4-23
