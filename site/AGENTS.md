# AGENTS.md (site/)

Guide for anyone, human or AI, changing the public site. The root
`AGENTS.md` covers the app; this file covers only `site/`.

## What this is

- `workbot-site`: WorkBot's public marketing site, a Next.js 16 app beside
  the app in the same repository, as an npm workspace.
- One page today: what WorkBot is, in one sentence, and 3 capabilities, with
  a link to the app.
- Served on port 3001 (`npm run dev -w site`), so it runs next to the app on
  port 3000.
- Static: every page is prerendered and needs no secret, environment
  variable, database or API call.

## What this is not

- Not the app. Requests, policies, the admin console and every API route
  live in the root `src/`. The site only links to the app.
- Not a place for shared code. Don't import from the root `src/`; the site
  builds on its own.
- Not a place for secrets. If a page seems to need one, it belongs in the app.

## Commands

Run from the repository root:

- `npm run dev -w site` starts the site on http://localhost:3001.
- `npm run check -w site` runs lint, typecheck and build for the site.
- `npm run check` (the root's) runs the site's check last.
- `npm install` at the root installs both apps; there is one lockfile.

## Rules

- Keep it static: no `"use client"` unless a page truly needs the browser.
- Style with Tailwind classes; the site has its own `globals.css`.
- Update this file and the root `README.md` when you add a page.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
