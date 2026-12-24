# WorkBot, the product

WorkBot is an operations assistant for Fieldstone Supply: it answers questions from the company's documents,
turns messages, calls and files into work requests, and researches a request when asked. Teams lose hours to
work that follows the same steps every time; WorkBot runs those steps and brings people in only to decide.

## The surfaces, and who uses each

| Surface                                 | Who uses it                                    | What for                                                                                   |
| --------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `/chat`                                 | Anyone, no sign-in                             | Questions answered from the FAQ and policies, with the source                              |
| `/voice`                                | Anyone; speak, or type when there is no speech | Describe a problem out loud; WorkBot asks up to 2 questions and files it                   |
| `/requests`, `/requests/new`            | Employees                                      | File, follow and edit work requests; file one from a document                              |
| `/requests/<id>`                        | Anyone, no sign-in (meant for the owning team) | Status, the research agent's report (Investigate), recordings                              |
| `/policies`                             | Employees                                      | The company policies, read as pages                                                        |
| `/dashboards`                           | Anyone, today                                  | A dashboard, form or timeline built from the live requests                                 |
| `/admin/inbox`                          | Reviewers                                      | Upload documents, approve or reject the doubtful ones                                      |
| `/admin/traces`, `/admin/prompts`       | Whoever runs WorkBot                           | Cost and failures of each model call; prompt versions and their split                      |
| `/settings`                             | Anyone                                         | See and forget what WorkBot remembers about you                                            |
| `npm run chat`, `explain`, `extract`, … | The team building WorkBot                      | The same engines in the terminal; `npm run chat` reads every section of the knowledge base |

Requests go to 3 teams: operations, finance and support.

## What WorkBot does not do

- **No sign-in.** A visitor is an anonymous cookie; anyone with the address can open the admin pages
  (prompt changes need `ADMIN_PASSWORD` in production).
- **No AI in production**, by the owner's choice: production has no model key. The AI features run locally.
- **No messages outside WorkBot.** Notifications stay in its outbox; nothing sends email or chat.
- **No actions in other systems.** It files requests; it never refunds, orders or changes an account.
- **The public chat sees only the FAQ and policies**, never the manuals, IT or people sections.
- **No fallback model.** If the model provider is down, the AI features fail (D14 in the decisions).

More: [docs/architecture.md](../../docs/architecture.md), and `README.md`'s Routes section.
