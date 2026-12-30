// Proposes a rule from one sentence, and adds it when a person approves:
//   npm run rule "Tickets about password resets go to operations"
//   npm run rule "Flag invoices over 5000 for the finance lead" -- --approve
// Prints the line and what it would change on stored records. With --approve
// it is added to the customer's .rules file.
// Thin wrapper around src/lib/rule-proposal.ts.

import path from "node:path";
import { parseArgs } from "node:util";

import { customer, customerId } from "@/lib/customer";
import { approve, dryRun, proposeRule } from "@/lib/rule-proposal";
import { modelFor } from "@/lib/routing";
import { rules } from "@/lib/rules";

const USAGE = 'Usage: npm run rule "<what the rule should do>" [-- --approve]';

async function main() {
  const { values, positionals } = parseArgs({
    args: process.argv.slice(2),
    allowPositionals: true,
    options: { approve: { type: "boolean", default: false } },
  });
  const [sentence, extra] = positionals;
  if (!sentence?.trim() || extra !== undefined) throw new Error(USAGE);

  const proposal = await proposeRule(sentence.trim(), modelFor("triage"), {
    rules,
    teams: customer.teams.map((team) => team.id),
  });
  if (!proposal.ok) {
    throw new Error(
      proposal.refused
        ? "The rule language can't write a rule for that."
        : `No usable rule: ${proposal.error}`,
    );
  }
  console.log(`${proposal.line}\n`);

  const changes = await dryRun(proposal.rule);
  for (const { id, field, from, to } of changes) {
    console.log(
      `  ${id}  ${field}: ${JSON.stringify(from)} → ${JSON.stringify(to)}`,
    );
  }
  console.log(
    `${changes.length} ${changes.length === 1 ? "change" : "changes"} on stored records`,
  );

  if (!values.approve) return;
  const file = approve(proposal.rule, { customerId });
  console.log(`\nAdded to ${path.relative(".", file)}`);
}

main().then(
  // The database's connection would keep the process open.
  () => process.exit(0),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
