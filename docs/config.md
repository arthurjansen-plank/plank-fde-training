# Configuration

How WorkBot's behavior is configuration, and code is what interprets it. Read this before bringing up a new customer,
adding a rule or adding a kind of record: each has its steps below, and none needs a change to code. The decision is D23
(`brain/architecture/decisions.md`).

## The split

| Layer         | Says                      | In WorkBot                                                                                                                                          |
| ------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Schemas       | What may exist            | `Settings` and `Overrides` (`src/lib/settings.ts`), `Customer` (`customer.ts`), the rule grammar (`rule-language.ts`), `Entity` (`entity-model.ts`) |
| Configuration | What this deployment does | `content/defaults.json`, `content/customers/<id>.json` and `<id>.rules`, `content/rules.rules`, `content/entities/*.json`                           |
| Code          | How configuration is read | `resolve`, `loadCustomer`, `parseRules` and `applyRules`, `generate` and `sync`, and the tools, workflows and pages                                 |

Every configuration file is parsed when the server starts, by its schema: a wrong file stops WorkBot with the file, the
field and, for a rule, the line and column, rather than failing at the first request. A prompt with a customer's name
in it is code that is really configuration; a file of nested conditions is configuration that is really code. Neither
is allowed here: names live in the customer's file, and conditions live in the rule language.

## Levels

A setting is read in one order, written once, in `resolve(defaults, overrides, routes)` (`src/lib/settings.ts`), and
`config.settings` (`src/lib/config.ts`) holds the result:

| Level               | Where                                       | Holds                                                                        |
| ------------------- | ------------------------------------------- | ---------------------------------------------------------------------------- |
| 1. Product defaults | `content/defaults.json`                     | Each task's routes, and how long a cached page is kept (`pageMaxAgeMinutes`) |
| 2. The customer     | `settings` in `content/customers/<id>.json` | The same fields, each optional                                               |
| 3. The environment  | `ROUTES` (`chat=anthropic/large`)           | One route first for a task, on one deployment                                |

A customer's value replaces the default's, field by field: a task it lists gets its list, and every other task keeps
the default's. A `ROUTES` pair then puts its route first among that task's routes. `src/lib/routing.ts` reads only the
resolved routes. `CUSTOMER` names the customer (`fieldstone` when unset); a user's own preferences are not a level yet.

The server reads the files. A client component never imports `customer.ts`: a page passes it what it needs as props
(the chat and the voice line take the assistant's name and the team names), and `requestModel(teams)` in
`src/lib/request-model.ts` builds the request schemas for a list of teams, which the server builds from the customer.

## Bring up a customer

Harbor Dental, the second tenant, took 2 files and no code. For a third:

1. Copy `content/customers/harbor-dental.json` to `content/customers/<id>.json` (lowercase words and hyphens). Set the
   company, the assistant's name, the teams (a team with `files` takes requests), `filing`, `defaultTeam` and
   `customerSections`. Add `settings` only for what differs from the defaults.
2. Write its routing rules in `content/customers/<id>.rules` (below), or leave the file out.
3. Run `CUSTOMER=<id> npm run build && CUSTOMER=<id> npm start`. A wrong file stops the build, naming the field.
4. Set `CUSTOMER` on the deployment. `src/lib/__tests__/tenant.test.ts` shows what to check: the name, the teams, the
   prompt and the routes.

## Rule language

What has a right answer is a rule, not a prompt (D22). The product's rules are in `content/rules.rules`, and a
customer's routing rules are in `content/customers/<id>.rules`, read after the product's. `src/lib/rules.ts` reads both
when it loads, `parseRules(text)` in `src/lib/rule-language.ts` turns each line into a `Rule`, and `printRules(rules)`
writes them back, a line each, in the same order. A rule table printed and parsed is the same table.

### Grammar

The grammar is in Ohm (`ohm-js`), in `src/lib/rule-language.ts`. Here it is in BNF.

**Terminals**: the keywords `rule on contact ticket invoice phone country company from email except route to when flag
total over`; the marks `:` `,` `"` `\` `-` `_` `+` `.` `#` `e` `E`; letters, digits, the newline and any other character.

**Non-terminals**: `<table>` (the start), `<rule>`, `<phone-rule>`, `<company-rule>`, `<route-rule>`, `<flag-rule>`,
`<strings>`, `<string>`, `<characters>`, `<character>`, `<name>`, `<name-chars>`, `<name-char>`, `<digits>`,
`<number>`, `<sign>`, `<fraction>`, `<exponent>`, `<exp-sign>`, `<comment>`.

**Productions**:

```bnf
<table>        ::= "" | <rule> <table>
<rule>         ::= <phone-rule> | <company-rule> | <route-rule> | <flag-rule>
<phone-rule>   ::= "rule" <name> "on" "contact" ":" "phone" "country" <digits>
<company-rule> ::= "rule" <name> "on" "contact" ":" "company" "from" "email"
                 | "rule" <name> "on" "contact" ":" "company" "from" "email" "except" <strings>
<route-rule>   ::= "rule" <name> "on" "ticket" ":" "route" "to" <name> "when" <strings>
<flag-rule>    ::= "rule" <name> "on" "invoice" ":" "flag" <name> "when" "total" "over" <number>

<strings>      ::= <string> | <string> "," <strings>
<string>       ::= '"' '"' | '"' <characters> '"'
<characters>   ::= <character> | <character> <characters>
<character>    ::= '\' '"' | '\' '\' | any character but '"', '\' and a newline

<name>         ::= <name-chars>, when they are not a keyword
<name-chars>   ::= <name-char> | <name-char> <name-chars>
<name-char>    ::= letter | digit | "-" | "_"

<digits>       ::= digit | digit <digits>
<number>       ::= <sign> <digits> <fraction> <exponent>
<sign>         ::= "" | "-"
<fraction>     ::= "" | "." <digits>
<exponent>     ::= "" | "e" <exp-sign> <digits> | "E" <exp-sign> <digits>
<exp-sign>     ::= "" | "+" | "-"

<comment>      ::= "#" followed by any characters up to the end of the line
```

- Spaces, newlines and comments may stand between the parts of a rule, never inside a word, a number or a string. A
  `#` inside a string is text.
- A keyword, a name or a number ends where no `<name-char>` follows: `country1` is not `country 1`.
- A blank text, or one with only comments, is no rules.

### One example per kind

```
rule contact-phone on contact: phone country 1
rule contact-company on contact: company from email except "gmail.com", "outlook.com"
rule route-finance on ticket: route to finance when "invoice", "payment"
rule invoice-finance-lead on invoice: flag finance_lead when total over 5000
```

### How an error reads

`parseRules` throws a `RuleSyntaxError` with `line`, `column` (both from 1) and a message that starts with them.

A text the grammar can't read says what it expected at the furthest point it reached. For a second line
`rule b on tikcet: route to finance when "y"`:

```
Line 2, column 11: expected invoice, ticket, or contact
```

A text it can read is then checked as the rule table always was: a repeated id, an
unknown team, a word that is not all `a` to `z`, a bad country code. The error points at what was refused:

```
Line 2, column 6: Rule "p": the id is used twice
```

`printRules` throws instead of writing what can't be read back: an id, team or flag that is not a `<name>`, or a string
with a line break.

### Add a rule

By hand: add a line to the customer's `.rules` file, run `npm test`, and the file is parsed again at start.

From a sentence: `npm run rule "<what the rule should do>"` asks the model for one line (`proposeRule` in
`src/lib/rule-proposal.ts`). It sends the grammar, the fields each kind reads, the customer's teams and the rules so
far. A line that doesn't parse, repeats an id or names a team the customer lacks goes back to the model once, with the
error. WorkBot then runs the rule alone on up to 100 stored records of its kind (`dryRun`) and prints what would change.
Nothing is written until a person adds `-- --approve`, which appends the printed line to the customer's file. The model
proposes; the parser and the dry run check; a person decides.

## Add a kind of record

A description in `content/entities/<name>.json` is the only hand-written part of a record. `vendor.json` is 19 lines:
a name, a plural, a label, who may create one (`access`), and its fields, each with a type (`text`, `number`,
`boolean`, `date`, `email` or `choice`) and, where it applies, `required`, `max`, `multiline`, `options` and `default`.
`Entity` refuses a description with no required field, a name used twice, or a default outside its options.

1. Write `content/entities/<name>.json`.
2. Run `npm run generate`. It writes 8 files per entity: the table, the module (Zod schemas and queries), the API route
   and its types, the admin page and its action, and a route test that creates a record and is refused without the
   first required field. It also writes `src/lib/entities/tables.ts` and `pages.ts`, which `schema.ts` and the admin
   navigation read. Each file is formatted with the repository's Prettier and starts with "Generated from … Do not
   edit."
3. Add the new routes to README's Routes table, and the table to the list in `src/mcp/__tests__/database.test.ts`.

Vendors and locations are the first 2: 37 lines of description became 16 files and 848 lines. The generator is 725
lines (`src/lib/entity-generator.ts`), the description's schema 145 and the command 89. `npm run generate -- --check`
writes nothing and fails on a file that differs from its description, is missing, or has no description left, so a hand
edit fails `npm run check`. To change a generated file, change its description or the generator.

## The check as a task graph

`npm run check` runs `turbo run` over `turbo.json`: 9 tasks, the app's `generate:check`, lint, format:check, typecheck,
test and build, and the site's lint, typecheck and build. They run in parallel, and each build waits for its typecheck,
as both write `.next`. A task whose inputs didn't change is restored from `.turbo/`; `CUSTOMER`, `ROUTES` and `OUTAGE`
are part of the test and build hashes. CI keeps `.turbo` per commit and restores the newest.

| Run                       | Where      | Time   | Tasks           |
| ------------------------- | ---------- | ------ | --------------- |
| Cold                      | CI         | 2m 35s | 9 run           |
| Warm, nothing changed     | CI         | 258 ms | 9 restored      |
| Cold                      | the laptop | 45.0 s | 9 run           |
| Warm, nothing changed     | the laptop | 0.32 s | 9 restored      |
| The same work, one by one | the laptop | 48.3 s | 9, sequentially |

The laptop's cold and sequential runs were at loads of 15 to 86 from other processes, so their gap is not a measure of
the parallelism; two forced cold runs at the highest loads timed 2 database tests out at their 5 s limit.

## What is not built

- **A user's preferences** as a level: settings stop at the deployment.
- **One deployment for several customers.** `CUSTOMER` picks one per deployment; the database, the knowledge base (still
  Fieldstone's documents) and the traces are not split by customer.
- **Everything in configuration.** `SAFETY` in `src/lib/system-prompt.ts` still names Security and People, Fieldstone's
  teams; changing it is a new prompt version and an eval run. The product's name (header, footer, user agents) stays
  WorkBot on purpose.
- **Editing or deleting** a generated record: the generated route and page create and list.
- **Rules from the model in production**: `npm run rule` runs on a developer's machine, against the local database.

## The monorepo, when a second app exists

The course draws `apps/web`, `apps/api`, `apps/workers` and `packages/schemas`, `config`, `agent`, `integrations`. WorkBot
keeps one deployable (the "no microservices" principle in `docs/architecture.md`, Day 26): the workflows run inside the
app (`/api/inngest`), and the site only links to it. A package with one reader is a layer, not a boundary, so the move
waits for its trigger:

- **A second app** that needs the same code: a worker deployed apart from the web app, or an API another team calls.
- **A second reader of a package**: the site reading the request schemas, or another repository using the rule
  language.

Then the move is mechanical, because the seams exist: `src/lib/settings.ts`, `customer.ts`, `request-model.ts`,
`rule-language.ts` and `entity-model.ts` import no database and no `config`, and become `packages/config` and
`packages/schemas`; `turbo.json` already runs the site as a second package, so the graph grows a package at a time.
