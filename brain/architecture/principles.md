# Architecture principles

Every design and pull request is held to these 7, from the Day 26 audit (`docs/architecture.md`, "The audit"). A
principle is broken only with a decision (`decisions.md`) that measures why.

| #   | Principle                                                                       | Test                                                                                                  |
| --- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 1   | **One deployable.** No microservices: a new feature goes in the app.            | Does it add a deploy, or a network call between our own parts? Then it needs a decision.              |
| 2   | **Postgres for data.** No document database.                                    | Does a new store hold what a table or a JSONB column could? Then use the table.                       |
| 3   | **Tools before retrieval.** No RAG by default: the agent finds and reads.       | Does an answer depend on vectors alone? `find`, `ls`, `cat` and `grep` must answer it without them.   |
| 4   | **Flat modules.** No layers: a route calls a function in `src/lib`.             | Does a class or file only pass a call through? Remove it.                                             |
| 5   | **One agent with good tools.** A second agent only when an eval shows it helps. | Is there an eval where the second agent beats one by more than the detectable change, 1.96·sd·√(2/n)? |
| 6   | **Configuration for what varies.** By customer, model or prompt, not in code.   | Does a new customer, model or prompt change need a code change? Then it belongs in configuration.     |
| 7   | **Boring technology.** Postgres, Inngest, Vercel, our own agent loop.           | Does a new dependency do what one we have does? Then it needs a decision, with its upgrade cost.      |

## The 4 questions

Ask them of any design, and write the answers in its pull request.

1. **How many places does adding a field touch?** A request field touches 10 files today, each its own work.
2. **What happens when a provider is down?** Each task falls back to its next route (D18); the judge fails instead.
3. **Can one engineer run the whole thing locally?** `npm run dev` and `npm run inngest`; with no `DATABASE_URL` the database is PGlite
   in `.data/pg`, no server. Only the model calls need a key (or `ant auth login`).
4. **Can an agent regenerate this part from configuration?** The customer, the routes and the prompts, yes; the
   tools and schemas are code.
