# Fleet tasks

The open batch: small tasks for the agent fleet, written with `/brief` or `/linear-fleet` (one Linear ticket split into
tasks). `node scripts/fleet.mjs file docs/fleet-tasks.md` files each one as a GitHub issue labeled `fleet`. Numbers go
on from the batches in `docs/fleet/`, so a new task never shares a title with a filed one; a finished batch moves there.

## F99: Send visitors without a session to sign in

### Goal

An employee page reached without a session lands on `/sign-in`, where a key becomes a 7-day session, and then returns
to the page it asked for. The proxy only checks that a session cookie or a bearer is present; the real check is
`requireUser` where the page reads its data. Part of WB-184: Send visitors without a session to sign in.

### Acceptance criteria

- [ ] `src/proxy.ts` redirects a request for `/admin`, `/requests`, `/dashboards` or `/voice` (and anything under them)
      that has neither a `workbot_session` cookie nor an `Authorization: Bearer` header to
      `/sign-in?next=<path and query>`, and passes every other request through; the visitor cookie keeps working.
- [ ] `src/lib/auth.ts` adds `requireUser(needed)` for pages and actions: the user of the request's cookie (through
      `cookies()`), a redirect to `/sign-in` without one, and `forbidden()` (Next.js `authInterrupts`, with
      `src/app/forbidden.tsx`) when the role is below `needed`; and `endSession(token)`.
- [ ] `/sign-in` takes a key; a good one sets the `workbot_session` cookie (httpOnly, `sameSite: "lax"`, secure on
      https, 7 days) and redirects to `next` only when it is a path on this site (starts with one `/`), else to `/`; a
      bad one shows "That key doesn't work." The page follows `docs/design/sign-people-and-services-in-with-keys-and-roles.html`.
- [ ] `src/components/site-header.tsx` names the signed-in user and role ("Ana · admin") with a Sign out button, and
      shows Sign in to anyone else.
- [ ] `README.md` gets a row for `/sign-in` in its Routes table (`src/test/consistency.test.tsx` checks every route has
      one) and says how the proxy and `requireUser` split the work; `src/AGENTS.md`'s line on `src/proxy.ts` says it
      sends visitors without a session to sign in.
- [ ] Tests: the proxy's redirect and pass-through; `next` refuses `//evil.example` and `https://…`; `requireUser`
      redirects with no session and is forbidden for a viewer where an agent is needed. `npm run check` passes.

### Constraints

The proxy imports nothing from `src/` (it may run apart from the app): write the cookie name in it. Don't add role
checks to the existing pages, actions or routes, and don't touch `ADMIN_PASSWORD`: a later task does both. Read the
pages in `node_modules/next/dist/docs/` on the proxy, `forbidden` and cookies first. Change only the files below.

Notes from the first try: the existing proxy tests ask for `/requests` without a session, so a redirect must still set
the visitor cookie, and the test "hands the new id to this same request" needs a public path. `SiteHeader` is on static
pages, so with Cache Components the signed-in user loads inside `<Suspense>`, and its link-order test gets the Sign in
link. The form can stay a server component: a bad key redirects back to `/sign-in` with an error flag. `next` must also
refuse `/\evil.example`, which browsers treat like `//`.

### Related code and docs

- changes: `src/proxy.ts`
- changes: `src/__tests__/proxy.test.ts`
- changes: `src/lib/auth.ts`
- changes: `src/lib/__tests__/auth.test.ts`
- changes: `src/app/sign-in/page.tsx`
- changes: `src/app/sign-in/actions.ts`
- changes: `src/app/sign-in/__tests__/actions.test.ts`
- changes: `src/app/forbidden.tsx`
- changes: `src/components/site-header.tsx`
- changes: `src/components/__tests__/site-header.test.tsx`
- changes: `next.config.ts`
- changes: `README.md`
- changes: `src/AGENTS.md`
- reads: `docs/design/sign-people-and-services-in-with-keys-and-roles.html`
- reads: `src/app/layout.tsx`
- reads: `node_modules/next/dist/docs/`

### Test

Write first, in `src/__tests__/proxy.test.ts`: "sends /admin/tickets without a session to sign in" expects a redirect to
`/sign-in?next=%2Fadmin%2Ftickets`, and "lets /policies through". In `src/lib/__tests__/auth.test.ts`: "requireUser
sends no one to sign in". They fail today because the proxy only sets the visitor cookie and `requireUser` doesn't exist.

## F100: Require a role on every tool and offer tools by role

### Goal

The model picks the tool, so each tool must say who may use it. Every `tool()` gets a required `access`, the lowest role
that may call it, and `toolsFor(role)` gives a role only the tools it may use. This step only declares and filters; the
next one makes each tool refuse a caller below its access. Part of WB-188: Require a role on every tool and offer tools
by role.

### Acceptance criteria

- [ ] `src/lib/roles.ts` exports `Access` (`"public" | "viewer" | "agent" | "admin"`, weakest first; `public` is no one
      signed in), `allows(role, access)`, and a request context: `withRole(role, fn)`, `currentRole()` (`"public"`
      when no `withRole` is around it, so a forgotten role fails closed) and `asOperator(fn)` (`withRole("admin", fn)`,
      for the CLIs). It uses `Role` from `src/lib/auth.ts` as a type only.
- [ ] `tool()` in `src/lib/tool.ts` requires `access: Access`, and `Tool` carries it, so a tool without one does not
      compile. `run` does not check it yet.
- [ ] Every tool says its access: `public` for `calculator`, `read_url`, `web_search` and the knowledge tools when their
      sections are only the customer sections; `viewer` for the knowledge tools over every section, `find_ticket`,
      `find_contact`, `save_finding`, `write_report` and the research loop's own tools; `agent` for `save_note`,
      `file_ticket`, `comment_on_ticket` and `browse_site`. Test tools take what their test needs.
- [ ] `toolsFor(role, options?)` in `src/lib/tools.ts` returns the employee tools the role allows: for `public` exactly
      the customer documents, `calculator`, `read_url` and `web_search`; a viewer gets no tool that writes.
- [ ] Tests: `allows` per pair, `currentRole()` is `public` outside a context, and `toolsFor` per role. `npm run check`
      passes.

### Constraints

Don't make `run` refuse anything, and don't change `src/lib/web-chat.ts`, `src/app/api/chat/route.ts` or the CLIs: the
next tasks do. Keep every tool's behavior. Change only the files below; the list comes from making `access` required and
running `tsc`.

### Related code and docs

- changes: `src/lib/roles.ts`
- changes: `src/lib/__tests__/roles.test.ts`
- changes: `src/lib/tool.ts`
- changes: `src/lib/tools.ts`
- changes: `src/lib/__tests__/tools.test.ts`
- changes: `src/lib/knowledge-tools.ts`
- changes: `src/lib/github.ts`
- changes: `src/lib/contacts.ts`
- changes: `src/lib/browse-site.ts`
- changes: `src/lib/investigate.ts`
- changes: `src/lib/frameworks/tools.ts`
- changes: `src/lib/__tests__/agent.test.ts`
- changes: `src/lib/__tests__/tool-loop.test.ts`
- changes: `src/lib/__tests__/web-chat.test.ts`
- reads: `src/lib/auth.ts`
- reads: `src/lib/web-chat.ts`
- reads: `src/lib/tracing.ts`

### Test

Write first, in `src/lib/__tests__/roles.test.ts`: "a role allows its own access and every weaker one", "no context is
public". In `src/lib/__tests__/tools.test.ts`: "offers public only the customer documents, the calculator and public
pages" and "offers a viewer no tool that writes". They fail today because `src/lib/roles.ts` and `toolsFor` don't exist.
