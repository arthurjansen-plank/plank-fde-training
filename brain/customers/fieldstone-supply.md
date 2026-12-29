# Fieldstone Supply, the customer

Fieldstone Supply sells and ships supplies to consumers and to business accounts, from its own warehouse.
It is the course's customer: no contract exists. What it asked for is the backlog (`docs/backlog/`), one
ticket each, and what WorkBot does today is [product/workbot.md](../product/workbot.md).

## Its teams

- **Support** answers customers: orders, returns, refunds, damaged parcels, price matching.
- **Finance** handles invoices, payment terms, credit notes and the larger refunds.
- **Operations** runs the warehouse, receiving, stock counts, shipping and purchasing.
- **People** and **IT** look after employees: onboarding, pay, leave, laptops, accounts, security.

What WorkBot needs to know about it (its name, teams, filing and the sections customers may read) is configuration,
`content/customers/fieldstone.json` (the default `CUSTOMER`), read only by `src/lib/customer.ts`. WorkBot's requests go to the first 3; questions about People and IT are answered from the knowledge base in the
terminal; the public chat can't read those sections.

## Its documents

- **The knowledge base:** 52 documents in `content/knowledge/` (policies, manuals, IT, FAQ, people). The
  public chat reads only the FAQ and policies.
- **What arrives:** invoices, customer emails, letters and job documents, read into records
  (`src/lib/document-model.ts`) and filed as requests.

## Rules it lives by that WorkBot must respect

- **Refunds:** a support agent refunds up to US$200 an order; a team lead approves up to US$1,000; finance
  above that (`content/knowledge/policies/refunds.md`). WorkBot never refunds; it may only explain the rule.
- **Personal details** about one employee (salary, contact details, reviews) are never passed to another.
- **Answers come from documents.** A limit, amount or deadline without a source is not stated.

## What it was promised, and the caveats

- **Requests filed from a message, a call or a document,** with a person checking any field the model is
  unsure of (under 0.7).
- **Answers with their source,** and "I don't know, ask <team>" when no document covers it.
- **Caveats it has been told:** no sign-in yet; the AI is off in production; replies can be wrong, which is
  why the doubtful ones go to a person.
