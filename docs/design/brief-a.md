# AI customer support platform (Brief A)

An online store gets 10,000 support tickets a day. It wants 80% of replies
automated, with quality held. It already has a help desk, a product catalog, an
order system and a knowledge base.

**Quality held** means two numbers, measured for each kind of ticket (order
status, return, product question…): a judge's mean score of 0.9 or more, and
fewer than 1 wrong reply in 100 when people audit.

This is a design: nothing here is built. Numbers marked † are starting values
that the store sets. Names in `code` are parts WorkBot already has, described in
[the architecture document](../architecture.md).

## 1. Architecture

### Three workflows

```mermaid
flowchart TB
  desk["Help desk<br/>a new customer message"] --> triage

  subgraph resolve["1. Resolve"]
    triage["Triage<br/>kinds, language, risk flags"] --> facts["Code fetches the order<br/>and the closest documents"]
    facts --> resolver["Resolver<br/>writes the reply"]
    resolver --> actor["Actor, only if needed<br/>proposes an action"]
    resolver --> judge
    actor --> judge["Judge<br/>scores the reply and the action"]
    judge --> gate{"Code decides:<br/>rules, flags, bar"}
  end

  subgraph escalate["2. Escalate"]
    person["Support agent sees the draft,<br/>the facts and the reason"]
  end

  subgraph learn["3. Learn, every week"]
    cases["Edits and audits<br/>become golden cases"] --> evals["Evals score<br/>new prompts"]
  end

  gate -- "all pass" --> sent["Check the rules again,<br/>run the action, reply"]
  gate -- "anything else" --> person
  person -- "approves or edits" --> sent
  person -- "edits" --> cases
  sent -- "audits" --> cases
```

1. **Resolve** starts with each customer message, a follow-up included. It ends
   with a sent reply or with a person.
2. **Escalate** gives a support agent a draft, the facts behind it and why it
   stopped. They approve, edit or rewrite. After 4 hours† without an answer, the
   team lead is told. It ends when the reply is sent.
3. **Learn** runs weekly and ends with a tested prompt version. A person checks the
   new golden cases before they count, and questions with no document go to the
   knowledge base's owner.

### How a kind of ticket earns automatic replies

- **It starts in draft mode:** every reply goes to a person first.
- **It sends alone after a clean batch:** 300 drafts in a row, chosen in advance,
  with a mean score of 0.9 and none wrong. If 1 in 100 were really wrong, a batch
  that clean would come up only 5% of the time. A failed batch needs a change
  before the next one, so a kind can't pass just by repeating.
- **The permission is for one prompt version on one model.** A new version, or the
  second provider, drafts for a person until it earns its own 300.
- **It can lose it:** people audit 300† sent replies of each kind a week, about 5
  hours at a minute each. With 3 or more wrong, code returns the kind to draft mode.

### Four agents

| Agent        | Model                                                | Tools                                                                     | Output                                                                                                    | Limits for one message |
| ------------ | ---------------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------- |
| **Triage**   | Haiku                                                | None                                                                      | Every kind in the message, its language, and risk flags                                                   | 1 call                 |
| **Resolver** | Haiku; Sonnet for a complaint or more than one issue | `find`, `cat` (knowledge base); `get_order`, `get_product`. All read only | The reply, with a source for each fact                                                                    | 6 calls, $0.05, 60 s   |
| **Actor**    | Haiku                                                | None: it fills in a form (refund, cancel, change address)                 | A proposed action. It can't run one                                                                       | 1 call                 |
| **Judge**    | The same size as the resolver                        | None: it sees the message, the facts, the reply and the action            | A score from 0 to 1, each unsupported claim, whether the reply matches the action, and its own risk flags | 1 call                 |

Only the resolver is a real agent that chooses its steps. The others are single
calls inside a fixed workflow. Code fetches the order and the closest documents
first, so most messages need 3 calls: triage, resolver, judge.

### What is in code, not in a prompt

| Rule                       | In code                                                                                                                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Who is asking**          | The customer comes from the help desk's verified sender. `get_order` only sees that customer's orders, whatever the message claims                                                          |
| **Refunds**                | The return is scanned in, within the return window (30 days†), and the refunds on an order line never pass its price                                                                        |
| **Approval**               | Once a customer's refunds and cancelled orders in 90 days pass $50† in total, a person approves                                                                                             |
| **Cancel, change address** | Cancel only before dispatch; the full payment goes back, and counts toward the $50†. A change of address always waits for a person: a stolen mailbox could redirect a parcel                |
| **Confidence bar**         | Below the kind's bar (0.9† to start), with an unsupported claim, or with a reply that doesn't match its action, it goes to a person                                                         |
| **Always a person**        | A flag for a complaint, legal, safety or "let me talk to someone", raised by triage, by the judge or by a word list in code                                                                 |
| **More than one issue**    | It sends alone only if every kind in the message may                                                                                                                                        |
| **Once only**              | Replies are keyed by the customer's message, so a follow-up still gets its answer. Actions are keyed by order line, so asking again never refunds twice                                     |
| **Anything else**          | What isn't allowed goes to a person. The rules run again just before the action, with the person's approval counted. If the action fails, no reply goes out and the ticket goes to a person |

**What code can't promise.** A model decides what a message is about, so a danger
that triage, the judge and the word list all miss would go out as a normal reply.
The audits measure how often. The message's text is data, not instructions, but a
fooled model could still propose a refund or a cancellation that meets every rule.
The most that can cost is $50† a customer every 90 days.

### The data, and why it lives there

| Data                                   | Where                                               | Why                                                                                        |
| -------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Tickets and replies                    | The help desk                                       | Support agents already work there; a second copy would drift                               |
| Orders and refunds                     | The order system, read live                         | A copied order status is wrong within minutes                                              |
| Products                               | The catalog; its text indexed                       | Price and stock are read live, descriptions are searched                                   |
| Knowledge base                         | Its current home, indexed in Postgres with pgvector | Its owner keeps editing it as today; the index is rebuilt on a change                      |
| Drafts, scores, decisions and actions  | Our Postgres                                        | It is the audit trail: who or what decided, on which facts. Text is deleted after 90 days† |
| Golden cases, prompt versions and bars | Our Postgres                                        | They are the store's own asset. Names and addresses are masked                             |

### Technology: WorkBot's parts, and what is new

| Need                    | Choice                                                                                                            | From WorkBot                                             |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Workflows and the queue | Inngest                                                                                                           | The document approval: retries, and waiting for a person |
| Reading a ticket        | Haiku with a Zod schema                                                                                           | `intake.ts`, `extract.ts`                                |
| Searching the knowledge | Postgres with pgvector                                                                                            | `knowledge.ts`                                           |
| Limits on an agent      | Our agent loop                                                                                                    | `agent.ts`                                               |
| Prompt versions, evals  | Our tables and golden cases                                                                                       | `prompts.ts`, `eval.ts`                                  |
| Cost and failures       | Traces and the hourly watch                                                                                       | `tracing.ts`, `watch.ts`                                 |
| **New**                 | Help desk and order connectors, the rules, the per-kind bars, sign-in, a second provider behind a circuit breaker | Nothing yet                                              |

### Why this shape

| Question   | Answer for this store                                      | So                                                                                              |
| ---------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Complexity | Tickets are short, and most are of a few kinds             | Fixed steps, with one agent that has tools                                                      |
| Team       | We assume 2 engineers                                      | One app, one database, few moving parts                                                         |
| Scale      | 7 tickets a minute on average, up to 35 at peaks (5 times) | A queue, with 40 tickets in work at once. If each takes a whole minute, that clears 40 a minute |
| Latency    | We assume customers wait hours today; a minute is enough   | The small model first, and time to judge each reply                                             |

### Build or buy

Buy what every store needs, build what makes this one's support good.

- **Keep:** the help desk, the order system and the catalog.
- **Buy:** the models, the workflow engine and the database hosting.
- **Build:** the rules, the bars, the golden cases and the connectors. The evals are
  how the store knows its quality, so it should own them.

### When something fails

| What fails         | What happens                                                                                                                                             |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The model provider | After repeated failures a circuit breaker stops calls to it and uses the second provider, which only drafts for people until each kind earns its own 300 |
| Both providers     | Tickets go to people with no draft, as they all do today                                                                                                 |
| The order system   | Tickets that need an order wait 10 minutes†, then go to a person. The others go on                                                                       |
| The judge          | No score means no automatic reply                                                                                                                        |
| Our whole platform | The help desk still holds every ticket, so support agents work as before                                                                                 |

### Tradeoffs

- **A fixed workflow with one agent over a team of agents**, because the steps are
  known, at the price of a person handling anything unusual.
- **The small model first over the large one for all**, because it costs a
  twentieth (Haiku $0.10 and Sonnet $2 per million input tokens), at the price of weaker writing. The judge and the bar catch part of it.
- **A judge on every reply over spot checks only**, because a wrong reply reaches a
  customer, at the price of one more call. A judge can miss what its model gets
  wrong, so people still audit a random sample.
- **Rules in code over rules in the prompt**, because a prompt can be talked out of
  a rule, at the price of a code change for each new one.
- **Kind by kind over everything at once**, because quality is proven first, at the
  price of reaching 80% later, and of people reading 300 drafts for each kind and
  each new prompt version.
- **Reading orders live over copying them**, because the answer must be right, at
  the price of depending on the order system being up.

### The risk in the 80%

We assume 80% of tickets are of common kinds and 20% are complaints or have more
than one issue. Some common tickets will miss the bar, so common kinds alone end
**under** 80%. Reaching the goal also needs some of the multi-issue tickets to pass
the bar. Two weeks of the store's past tickets will show whether the split is
right, and that is the first thing to measure.

## 2. Feature proposal

The goal is 80% of replies automated with quality held. The pain is on two sides:
support agents answer the same few questions all day, and customers wait for it.

| #   | Feature                                 | What the store gets                                                                                                    | Impact | Effort | Lands         |
| --- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------ | ------ | ------------- |
| 1   | **Sort every ticket**                   | Each ticket reaches the right queue at once, with risky ones first                                                     | High   | Low    | Week 1        |
| 2   | **Draft every reply**                   | Support agents check a sourced draft in the help desk instead of starting from nothing                                 | High   | Medium | Week 2        |
| 3   | **Answer order status alone**           | The first kind of ticket answered in about a minute, if it passes its 300 drafts                                       | High   | Medium | Week 3        |
| 4   | **Refunds and cancellations, by rules** | Once the kind passes its 300 drafts, small ones that meet the rules are done at once; the rest arrive ready to approve | High   | High   | Weeks 4 to 6  |
| 5   | **Learn from edits**                    | Weekly tests from the agents' own corrections, and a list of missing articles                                          | Medium | Medium | Weeks 7 and 8 |

**Week 0** measures two weeks of past tickets, before anything is built: how many
are of common kinds, and how many are hard.

**The first version is 1 to 3.** It is useful even if no kind ever earns automatic
replies: the sorting and the drafts already save time. From week 4, other kinds
follow order status one at a time. Until feature 5, people pick the test cases by
hand, and the weekly audit runs from the first automatic reply. The second model provider
joins in week 7.

**We promise** (each can be measured)

- By the end of week 2, every ticket is sorted and has a draft, unless a system it
  needs is down.
- No kind of ticket sends alone before 300 drafts in a row with none wrong.
- No refund over the store's limit without a person.
- Every week: the share automated, the wrong replies found and the dollars spent.

**We caveat**

- Order status goes live in week 3 **only if it passes**. We won't lower the bar to
  meet the date.
- The 80% is the goal, not a promise with a date. It grows kind by kind, and simple
  tickets alone end under it. By week 8 the results will show whether it is in reach.
- The model will sometimes be wrong. The aim is fewer than 1 in 100, not zero.
- Wrong articles give wrong answers, so the knowledge base needs an owner.

### What it costs a day

Prices per million tokens: Haiku $0.10 in and $0.50 out, Sonnet $2 in and $10 out.
Two things are assumed: one customer message per ticket, and the token counts below.

| Part                                                | Tickets    | Calls each | Tokens a call (in, out) | A day         |
| --------------------------------------------------- | ---------- | ---------- | ----------------------- | ------------- |
| Common tickets: triage, resolver and judge on Haiku | 8,000      | 3          | 2,000, 300              | $8.40         |
| Complaints and several issues: triage on Haiku      | 2,000      | 1          | 2,000, 300              | $0.70         |
| The same tickets: resolver and judge on Sonnet      | 2,000      | 4          | 3,000, 500              | $88.00        |
| Actor on Haiku, for a quarter of tickets            | 2,500      | 1          | 2,000, 300              | $0.88         |
| **Total**                                           | **10,000** |            |                         | **about $98** |

That is about 1 cent a ticket. **Budget $250 a day**, because two guesses could be low:

- with 35% hard tickets instead of 20%, it is about $163;
- with 2 messages a ticket instead of 1, it is about $196;
- with both, it is about $326, over the budget. An alert at $200 comes first.

**Not included:** hosting, the workflow engine and the second provider, which need
quotes, and people's time: about 5 hours to
read the 300 drafts of each kind, then about 5 hours a week to audit it. If that
grows past what the team can give, new kinds wait.

## 3. The pitch (5 minutes)

**1. The problem (50 s).** You get 10,000 tickets a day, about 7 every minute, and
you want 80% of the replies automated without getting worse at support. We expect
most of them to be the same few questions: where is my order, can I return this,
does it fit. Your past tickets will tell us. If we're right, your team types the
same answers all day, and customers with a hard problem wait behind the easy ones.
The risk isn't that a machine can't write a reply. It's that it sends a wrong one,
with your name on it.

**2. What you get (50 s).** Three things in three weeks. In week 1, every ticket
is sorted the moment it arrives, so nobody spends time routing and risky ones go
first. In week 2, every ticket has a draft in the help desk you already use, with
the order and the article it came from, so your team checks instead of typing. In
week 3, "where is my order" answers itself in about a minute, if it has passed its
test. After that come returns and refunds, then the other kinds, one at a time.

**3. Why you can trust it (65 s).** A kind of ticket has to earn the right to
answer alone. Your team reads 300 drafts in a row, and not one can be wrong. After
that, a second check scores every reply before it goes, and your people audit a
sample each week. Three wrong ones, and that kind goes back to your team. Money
works differently: the AI never decides it. It can ask for a refund, and your
rules, written in code, say yes or no. Over your limit, a person approves. Any
complaint, legal threat or safety problem we detect goes to a person, and so does
anyone who asks for one. Three checks look for them, and the audits show what they
miss.

**4. What it costs (50 s).** We estimate the AI at about $98 a day for all 10,000
tickets, which is about one cent each. Plan for $250, because some tickets will be
harder than we think. Easy tickets use a small model and only hard ones use the
large one. With the large one for everything, the same day would cost about $290.
Hosting, the workflow engine and a second provider are extra, and I'll bring
quotes. Your team's time goes into checking: about 5 hours a week for each kind
that answers alone.

**5. What I won't promise (35 s).** I won't promise 80% by a date. The simple
tickets alone probably won't get you there, so some harder ones have to pass too.
You'll see the number every week, and by week 8 you'll know if 80% is in reach. If
you stop after week 3, you still keep the sorting, the drafts and whatever has
passed.

**6. The ask (50 s).** To start I need five things. Two weeks of past tickets, so
we measure before we build. Access to the help desk, the catalog and the order
system. Two support agents, an hour a day each, to check drafts and audits, and
about 5 more hours a week for each kind after the first. One person who owns the
knowledge base. And your refund limit: I suggest $50. Can we have the past tickets
by Friday? We measure them next week, and start building the Monday after.

| We can                    | So the store gets             | Measured by                              |
| ------------------------- | ----------------------------- | ---------------------------------------- |
| Sort a ticket in one call | Less time lost routing        | Minutes until it reaches the right queue |
| Draft with sources        | Less agent time on each reply | Minutes per reply, share sent unedited   |
| Hold replies under a bar  | Fewer wrong replies           | Wrong replies per 100 audited            |
| Keep refund rules in code | No surprise refunds           | Refunds outside the rules: 0             |

### Questions to expect

- **What if it tells a customer something wrong?** It will happen. The check before
  sending and the weekly audit keep it rare, every reply keeps its sources, and 3
  wrong in 300 send that kind back to your team.
- **Can a customer trick it into a refund?** They may fool the AI, but not the rules.
  The most it can cost is $50 a customer every 90 days.
- **Why not buy this from our help desk's vendor?** Try it: run the same past tickets
  through both. If theirs passes the same 300, buy it. The rules and the test cases
  are yours either way.
- **What if the AI provider goes down?** Tickets go to your team, as today. From week 7, a second provider takes over the drafts.
- **Will I need fewer people?** That is your decision. The first gain is time for the
  hard tickets, and the plan needs your best agents to check its work.
- **Can it be faster than 3 weeks?** Sorting and drafts, perhaps, if access comes
  early. The test of 300 drafts doesn't get shorter.
