# Fleet tasks

The open batch: small tasks for the agent fleet, written with `/brief` or `/linear-fleet` (one Linear ticket split into
tasks). `node scripts/fleet.mjs file docs/fleet-tasks.md` files each one as a GitHub issue labeled `fleet`. Numbers go
on from the batches in `docs/fleet/`, so a new task never shares a title with a filed one; a finished batch moves there.

## F86: Resolve settings from defaults and the customer's file

### Goal

What a customer might change is read in one order of precedence, written once: the product's defaults in
`content/defaults.json`, then the customer's `settings`, then `ROUTES`. The routes table and the age of a cached page
move out of code, and `routing.ts` reads only the resolved routes. Part of WB-171: Resolve settings from defaults and
customer files.

### Acceptance criteria

- [ ] `content/defaults.json` holds `routes` (each task's routes in order, as `routes` in `src/lib/routing.ts` has them today) and `pageMaxAgeMinutes` (60, `PAGE_MAX_AGE_MS` in `src/lib/tools.ts` today).
- [ ] `src/lib/settings.ts` imports only `zod` and `content/defaults.json`, and exports `TASKS`, `Task`, `ROUTE_NAMES`, `Route`, `parseRoutes` (moved from `routing.ts`, which re-exports them, so no caller changes its import), the `Settings` schema (every task, each a non-empty list of known routes with no repeats; `pageMaxAgeMinutes` a positive integer), the `Overrides` schema (the same fields, each optional, `routes` per task; strict), `defaults` (`Settings.parse` of the file) and `resolve(defaults, overrides, routesEnv)`.
- [ ] `resolve` holds the precedence: a task the customer lists replaces the default's list for that task, the other tasks and fields keep the default's, then a `ROUTES` pair puts its route first among that task's routes (a task with one route takes the pair's alone, as `routesFor` does today).
- [ ] `Customer` in `src/lib/customer.ts` takes an optional `settings: Overrides`, so a bad route or task in the customer's file fails when it loads, naming the path (`settings.routes.chat.0`).
- [ ] `config.settings` in `src/lib/config.ts` is `resolve(defaults, customer.settings, env.routes)`, in place of `config.routes`: a bad `ROUTES` pair throws when the configuration loads. `routing.ts`'s `routes` and `routesFor(task)` read `config.settings.routes`; `read_url` keeps a page `config.settings.pageMaxAgeMinutes`.
- [ ] The tests below pass, and `npm run check` passes.

### Constraints

Change only the files below. `settings.ts` must not import `config.ts`, `routing.ts`, `customer.ts` or
`providers.ts`: `providers.ts` imports `config.ts`, and `config.ts` will import `settings.ts` and `customer.ts`, so any
of those would be a cycle. Write `ROUTE_NAMES` out in `settings.ts`, and keep a compile-time check in `routing.ts` that
each route's provider is a key of `MODEL_SIZES`. `customer.ts` stays safe to import in the browser: it imports
`settings.ts`, never `config.ts`. Read `config.settings` inside `routesFor` and inside `read_url`'s `run`, never at a module's top level: 6 tests replace `@/lib/config` with a partial mock (`vi.mock("@/lib/config"`, such as `src/lib/__tests__/admin.test.ts`), and a top-level read would crash every module that imports `routing.ts` there. Don't change `content/customer.json`. No model calls, no network.

### Related code and docs

- changes: `content/defaults.json`
- changes: `src/lib/settings.ts`
- changes: `src/lib/__tests__/settings.test.ts`
- changes: `src/lib/customer.ts`
- changes: `src/lib/config.ts`
- changes: `src/lib/routing.ts`
- changes: `src/lib/__tests__/routing.test.ts`
- changes: `src/lib/tools.ts`
- reads: `src/lib/env.ts`
- reads: `src/lib/cache.ts`
- reads: `docs/routing.md`
- reads: `AGENTS.md`

### Test

Write first, in `src/lib/__tests__/settings.test.ts`: "keeps the defaults without overrides", "takes the customer's
routes for a task and the defaults for the rest", "puts a ROUTES pair first, after the customer's list", "lets a
customer change the page age alone", "refuses an unknown task or route in the overrides, naming the path" and "refuses a
bad ROUTES pair". They fail today because `src/lib/settings.ts` doesn't exist. Move the `parseRoutes` and `routesFor`
cases of `routing.test.ts` to the new shape (`resolve` with a `ROUTES` string, not an overrides object).

## F87: Parse and print the rules as a small language

### Goal

The rules of Day 28 can be written as lines a person reads in a diff and a model can write, checked by one grammar:
`parseRules` turns text into the same `Rule` objects `content/rules.json` gives today, and `printRules` writes them back.
Part of WB-172: Parse and print the rule language.

### Acceptance criteria

- [ ] `src/lib/rule-language.ts` holds an Ohm grammar (`ohm-js`) with a line per rule kind, the keywords as lexical rules, `ident` (an id such as `route-finance`, or a team) a name that is not a keyword, strings in double quotes with `\"` and `\\` escapes, and `#` comments to the end of a line. The 4 kinds read like `rule contact-phone on contact: phone country 1`, `rule contact-company on contact: company from email except "gmail.com", "outlook.com"`, `rule route-finance on ticket: route to finance when "invoice", "payment"` and `rule invoice-finance-lead on invoice: flag finance_lead when total over 5000`. A blank text is no rules.
- [ ] Semantics build the `Rule` objects of `src/lib/rules.ts`, then check them with its `parseRules` (a repeated id, an unknown team), so the engine doesn't change. `parseRules(text)` in `rule-language.ts` throws a `RuleSyntaxError` with `line`, `column` and a message that starts `Line <n>, column <m>:`.
- [ ] `printRules(rules)` writes one line per rule in the same order, and `parseRules(printRules(rules))` equals `rules` for the table in `content/rules.json`.
- [ ] `docs/config.md` starts with a "Rule language" section: the grammar in BNF (terminals, non-terminals and productions), one example per kind, and how an error reads.
- [ ] 20 tests or more pass: every production, the escapes, the comments, keywords refused as names, the empty text, errors with their line and column, and the round trip of `content/rules.json`. `npm run check` passes.

### Constraints

Change only the files below. Don't change `src/lib/rules.ts` or `content/rules.json`: the rules still load from the
JSON until another task moves them. Import `rules.ts`'s `parseRules` under another name. Ohm's documentation is in `node_modules/ohm-js` once installed, and at ohmjs.org. No model calls, no network.

### Related code and docs

- changes: `src/lib/rule-language.ts`
- changes: `src/lib/__tests__/rule-language.test.ts`
- changes: `docs/config.md`
- reads: `src/lib/rules.ts`
- reads: `content/rules.json`
- reads: `docs/data-layer.md`

### Test

Write first, in `src/lib/__tests__/rule-language.test.ts`: "parses the rules table printed and gives it back"
expects `parseRules(printRules(rules))` to equal the parsed `content/rules.json`, and "names the line and column of a
typo" expects `parseRules("rule a on ticket: route to finance when \"x\"\nrule b on tikcet: …")` to throw at line 2. They
fail today because `src/lib/rule-language.ts` doesn't exist.

## F88: Describe an entity and generate its files

### Goal

A short description of a record (its fields, their checks and who may write) turns into the files a hand-written
record takes today: the table, the module with its Zod schemas and queries, the API route, the page with its form, and a
test. The generator returns them as text; writing them to disk is another task. Part of WB-173: Describe and generate an
entity.

### Acceptance criteria

- [ ] `src/lib/entity-model.ts` exports the `Entity` schema: `name` and `plural` (lowercase letters), `label`, `access` (`"admin"` or `"public"`: who may create one), and `fields`, each a `name` (camelCase), a `type` (`text`, `number`, `boolean`, `date`, `email` or `choice`) and optional `required`, `max` and `multiline` (text only), `options` (choice only, required there) and `default`. It refuses a description with no required field, a field name used twice, a `choice` default outside its options, and an option on the wrong type, each with a message naming the field.
- [ ] `src/lib/entity-generator.ts` exports `generate(entity)`, which returns `{ path, content }[]` built from template strings, shaped like the hand-written code: the table statement (`CREATE TABLE IF NOT EXISTS <plural>`, snake_case columns, `id uuid` and `created_at`), the module `src/lib/entities/<name>.ts` (the Zod schema of a row and of a new one, and `list`/`create` queries with `$1` params, each row parsed), the route `src/app/api/<plural>/route.ts` and `types.ts` (GET lists, POST answers 400 with the issues, as `src/app/api/AGENTS.md` says), the page `src/app/admin/<plural>/page.tsx` and its `actions.ts` (a form from the fields and a table of the rows), and `src/app/api/<plural>/__tests__/route.test.ts` (creates a record from the required fields; is refused without the first one).
- [ ] `index(entities)` returns the 2 files the hand-written code will import: `src/lib/entities/tables.ts` (each table statement) and `src/lib/entities/pages.ts` (each page's `href` and `label`).
- [ ] The tests below pass, and `npm run check` passes.

### Constraints

Change only the files below. Generate strings only: write no file, run no Prettier, and wire nothing into
`src/lib/schema.ts` or the admin navigation; another task does. Every generated statement passes values as `$1, $2`
params and parses rows with Zod. Plain TypeScript, no template library. No model calls, no network.

### Related code and docs

- changes: `src/lib/entity-model.ts`
- changes: `src/lib/__tests__/entity-model.test.ts`
- changes: `src/lib/entity-generator.ts`
- changes: `src/lib/__tests__/entity-generator.test.ts`
- reads: `src/lib/notify.ts`
- reads: `src/app/api/requests/route.ts`
- reads: `src/app/api/requests/types.ts`
- reads: `src/app/api/AGENTS.md`
- reads: `src/app/admin/tickets/page.tsx`
- reads: `src/app/admin/tickets/actions.ts`
- reads: `src/lib/schema.ts`

### Test

Write first, in `src/lib/__tests__/entity-model.test.ts`: "refuses a description with no required field", "refuses a
field named twice" and "refuses a default outside its options". In `src/lib/__tests__/entity-generator.test.ts`:
"generates the table, module, route, page and test of a vendor" checks each path and that the table has a column per
field, the module a `$1` param, and the route a 400. They fail today because neither module exists.
