import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import { generateText, type LanguageModel } from "ai";
import { z } from "zod";

import { query } from "@/lib/db";
import { parseRules, printRules, RULE_GRAMMAR } from "@/lib/rule-language";
import { applyRules, type Rule, rules } from "@/lib/rules";

// A rule in a person's words becomes a line of the rule language. The model
// only writes the line: the parser checks it, a dry run shows what it would
// change, and nothing is saved until a person approves it.

export type Proposal =
  | { ok: true; rule: Rule; line: string }
  | { ok: false; refused: true }
  | { ok: false; refused?: false; error: string };

type Context = { rules: Rule[]; teams: string[] };

const instructions = ({ rules: current, teams }: Context) =>
  `You turn one sentence into one rule of WorkBot's rule language.

The grammar, in Ohm:
${RULE_GRAMMAR}
The fields each kind of rule reads:
- ticket: title, body, team
- contact: phone, email, company
- invoice: total

The team ids: ${teams.join(", ")}.

The rules so far (give the new one an id none of them has):
${printRules(current)}

Answer with the one line of the new rule and nothing else: no explanation, no code fence. A route rule's words are lowercase, letters a to z only. If the sentence asks for no rule this language can write, answer NONE.`;

// The rule in the model's answer, or why it can't be taken.
function read(
  answer: string,
  context: Context,
): { rule: Rule } | { error: string } {
  let parsed: Rule[];
  try {
    parsed = parseRules(answer);
  } catch (error) {
    return { error: (error as Error).message };
  }
  if (parsed.length !== 1)
    return { error: `Expected one rule, got ${parsed.length}` };
  const [rule] = parsed;
  if (context.rules.some((other) => other.id === rule.id))
    return { error: `The id "${rule.id}" is taken` };
  if (rule.kind === "route" && !context.teams.includes(rule.team))
    return { error: `No team "${rule.team}"` };
  return { rule };
}

export async function proposeRule(
  sentence: string,
  model: LanguageModel,
  context: Context,
): Promise<Proposal> {
  let prompt = sentence;
  let error = "";
  // The answer, then one retry that sees what was wrong with it.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const { text } = await generateText({
      model,
      instructions: instructions(context),
      prompt,
    });
    const answer = text.trim();
    if (answer === "NONE") return { ok: false, refused: true };
    const result = read(answer, context);
    if ("rule" in result)
      return { ok: true, rule: result.rule, line: printRules([result.rule]) };
    error = result.error;
    prompt = `${sentence}\n\nYour last answer was:\n${answer}\n\nIt was refused: ${error}\nAnswer again with the corrected line only.`;
  }
  return { ok: false, error };
}

export type DryRunChange = {
  id: string;
  field: string;
  from: unknown;
  to: unknown;
};

type Stored = { id: string; record: Record<string, unknown> };

const Text = z.string().nullable();
const TicketRow = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
  team: Text,
  team_rule: Text,
});
const ContactRow = z.object({
  id: z.string(),
  phone: Text,
  email: Text,
  company: Text,
});
const InvoiceRow = z.object({
  id: z.uuid(),
  // jsonb comes back parsed from pg and PGlite; a string is parsed here.
  data: z.preprocess(
    (value) => (typeof value === "string" ? JSON.parse(value) : value),
    z.record(z.string(), z.unknown()),
  ),
});

// The newest stored records of a kind, as the rules read them.
const stored: Record<Rule["on"], (limit: number) => Promise<Stored[]>> = {
  ticket: async (limit) => {
    const rows = await query(
      `SELECT id, title, body, team, team_rule FROM tickets
       ORDER BY updated_at DESC, id LIMIT $1`,
      [limit],
    );
    return rows.map((row) => {
      const { id, title, body, team, team_rule } = TicketRow.parse(row);
      return { id, record: { title, body, team, teamRule: team_rule } };
    });
  },
  contact: async (limit) => {
    const rows = await query(
      `SELECT id, phone, email, company FROM contacts
       ORDER BY seen_at DESC, id LIMIT $1`,
      [limit],
    );
    return rows.map((row) => {
      const { id, ...record } = ContactRow.parse(row);
      return { id, record };
    });
  },
  invoice: async (limit) => {
    const rows = await query(
      `SELECT id, data FROM documents WHERE kind = 'invoice'
       ORDER BY created_at DESC, seq DESC LIMIT $1`,
      [limit],
    );
    return rows.map((row) => {
      const { id, data } = InvoiceRow.parse(row);
      return { id, record: data };
    });
  },
};

// The engine's own applyRules with this rule as the whole table. It is
// synchronous, so nothing else runs while the table is swapped.
function applyAlone(rule: Rule, record: Record<string, unknown>) {
  const saved = rules.splice(0, rules.length, rule);
  try {
    return applyRules(rule.on, record).changes;
  } finally {
    rules.splice(0, rules.length, ...saved);
  }
}

// What the rule would change on stored records. Writes nothing.
export async function dryRun(
  rule: Rule,
  { limit = 100 }: { limit?: number } = {},
): Promise<DryRunChange[]> {
  const records = await stored[rule.on](limit);
  return records.flatMap(({ id, record }) => {
    // A team a rule set is open to the new rule; a person's choice is not.
    const input = record.teamRule ? { ...record, team: null } : record;
    return (
      applyAlone(rule, input)
        // teamRule only notes which rule set the team.
        .filter(({ field, to }) => field !== "teamRule" && record[field] !== to)
        .map(({ field, to }) => ({
          id,
          field,
          from: record[field] ?? null,
          to,
        }))
    );
  });
}

// Adds the rule to the customer's file and returns the file's path. A file
// that no longer parses is put back as it was.
export function approve(
  rule: Rule,
  { customerId, root = "." }: { customerId: string; root?: string },
): string {
  const file = path.resolve(
    root,
    "content",
    "customers",
    `${customerId}.rules`,
  );
  const before = existsSync(file) ? readFileSync(file, "utf8") : undefined;
  const start = before ?? `# ${customerId}'s routing rules.\n`;
  const gap = start === "" || start.endsWith("\n") ? "" : "\n";
  writeFileSync(file, `${start}${gap}${printRules([rule])}\n`);
  try {
    parseRules(readFileSync(file, "utf8"));
  } catch (error) {
    if (before === undefined) rmSync(file);
    else writeFileSync(file, before);
    throw error;
  }
  return file;
}
