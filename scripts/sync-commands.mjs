// Writes .opencode/commands/<skill>.md from each .claude/skills/<skill>/SKILL.md, so a person can run
// every skill as /<skill> in OpenCode too. OpenCode loads the skills by itself; commands are how a
// person starts one. Run it when a skill changes: npm run sync:commands.

import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { format } from "prettier";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const SKILLS_DIR = path.join(ROOT, ".claude/skills");
export const COMMANDS_DIR = path.join(ROOT, ".opencode/commands");

// The skill's description and body. A skill without front matter, or without
// a description, is refused: OpenCode would show an empty command.
export function parseSkill(source, name) {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(source);
  const description = match && /^description: (.+)$/m.exec(match[1]);
  if (!description)
    throw new Error(`${name}: SKILL.md has no description in its front matter`);
  return {
    description: description[1].trim(),
    body: source.slice(match[0].length).trim(),
  };
}

// The command file for a skill, formatted as Prettier would, so npm run check
// passes. Both CLIs replace $ARGUMENTS with what the person typed after the
// command, so the body is the skill's own.
export async function commandFor(name, source) {
  const { description, body } = parseSkill(source, name);
  return format(
    `---\ndescription: ${JSON.stringify(description)}\n---\n\n<!-- Written by scripts/sync-commands.mjs from .claude/skills/${name}/SKILL.md. Edit the skill, then run npm run sync:commands. -->\n\n${body}\n`,
    { parser: "markdown" },
  );
}

export function skillNames() {
  return readdirSync(SKILLS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  rmSync(COMMANDS_DIR, { recursive: true, force: true });
  mkdirSync(COMMANDS_DIR, { recursive: true });
  for (const name of skillNames()) {
    const source = readFileSync(
      path.join(SKILLS_DIR, name, "SKILL.md"),
      "utf8",
    );
    writeFileSync(
      path.join(COMMANDS_DIR, `${name}.md`),
      await commandFor(name, source),
    );
  }
  console.log(`Wrote ${skillNames().length} commands to .opencode/commands/.`);
}
