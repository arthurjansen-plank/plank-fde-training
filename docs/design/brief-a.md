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
| Latency    | Customers wait hours today; a minute is enough             | The small model first, and time to judge each reply                                             |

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
