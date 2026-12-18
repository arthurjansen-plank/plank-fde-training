import { globSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import { parse as parseJson5 } from "json5";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { commandFor, COMMANDS_DIR, SKILLS_DIR } from "../sync-commands.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const IGNORED = ["node_modules", ".next", ".git"];

const mcpSchema = z.object({
  mcpServers: z.record(z.string(), z.unknown()),
});
const opencodeSchema = z.object({
  instructions: z.array(z.string()),
  mcp: z.record(z.string(), z.unknown()),
});

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function readRoot(file: string): string {
  return readFileSync(path.join(ROOT, file), "utf8");
}

function parseConfig<T extends z.ZodType>(
  file: string,
  schema: T,
  value: unknown,
): z.infer<T> {
  const result = schema.safeParse(value);
  if (!result.success) {
    const issue = result.error.issues[0];
    const where = issue ? issue.path.map(String).join(".") || "root" : "root";
    const why = issue?.message ?? "a valid config";
    throw new Error(
      `${file} is missing or has an invalid ${where}: ${why}; fix the file so the agents share the same settings.`,
    );
  }
  return result.data;
}

function parseFile(file: string, parser: (text: string) => unknown): unknown {
  try {
    return parser(readRoot(file));
  } catch (error) {
    throw new Error(
      `${file} cannot be parsed: ${messageOf(error)}; fix the file so the agents share the same settings.`,
    );
  }
}

function sortedSet(values: string[]): string[] {
  return [...new Set(values)].sort();
}

function codexMcpNames(source: string): string[] {
  return sortedSet(
    [...source.matchAll(/^\[mcp_servers\.([^\]\r\n]+)\][ \t]*(?:#.*)?$/gm)].map(
      (match) => match[1].trim(),
    ),
  );
}

function codexSkillPaths(source: string): string[] {
  const paths: string[] = [];
  for (const header of source.matchAll(
    /^\[\[skills\.config\]\][ \t]*(?:#.*)?$/gm,
  )) {
    const rest = source.slice((header.index ?? 0) + header[0].length);
    const nextSection = /^\[/m.exec(rest);
    const block = nextSection ? rest.slice(0, nextSection.index) : rest;
    const entry = /^[ \t]*path[ \t]*=[ \t]*"([^"]*)"[ \t]*(?:#.*)?$/m.exec(
      block,
    );
    if (entry) paths.push(entry[1]);
  }
  return paths;
}

function relativeToRoot(file: string): string {
  const absolute = path.isAbsolute(file) ? file : path.join(ROOT, file);
  return path.relative(ROOT, absolute).split(path.sep).join("/");
}

function nestedAgents(): string[] {
  return globSync("**/AGENTS.md", {
    cwd: ROOT,
    exclude: ["**/node_modules/**", "**/.next/**", "**/.git/**", "AGENTS.md"],
  })
    .map(relativeToRoot)
    .filter((file) => file !== "AGENTS.md")
    .filter(
      (file) =>
        !file
          .split("/")
          .slice(0, -1)
          .some((part) => IGNORED.includes(part)),
    )
    .sort();
}

const codex = readRoot(".codex/config.toml");
const claude = parseConfig(
  ".mcp.json",
  mcpSchema,
  parseFile(".mcp.json", (text) => JSON.parse(text) as unknown),
);
const opencode = parseConfig(
  "opencode.jsonc",
  opencodeSchema,
  parseFile("opencode.jsonc", (text) => parseJson5(text) as unknown),
);

describe("agent configs", () => {
  it("uses the same MCP server names in all three configs", () => {
    const claudeNames = sortedSet(Object.keys(claude.mcpServers));
    const codexNames = codexMcpNames(codex);
    const opencodeNames = sortedSet(Object.keys(opencode.mcp));
    const errors: string[] = [];

    for (const name of claudeNames) {
      if (!codexNames.includes(name)) {
        errors.push(
          `.codex/config.toml is missing [mcp_servers.${name}] from .mcp.json; add the header so all three agents see the same servers.`,
        );
      }
      if (!opencodeNames.includes(name)) {
        errors.push(
          `opencode.jsonc is missing "${name}" in "mcp" from .mcp.json; add the entry so all three agents see the same servers.`,
        );
      }
    }
    for (const name of codexNames.filter(
      (value) => !claudeNames.includes(value),
    )) {
      errors.push(
        `.codex/config.toml has [mcp_servers.${name}] that .mcp.json does not list; add it to .mcp.json and opencode.jsonc, or remove it, so the agents match.`,
      );
    }
    for (const name of opencodeNames.filter(
      (value) => !claudeNames.includes(value),
    )) {
      errors.push(
        `opencode.jsonc has "${name}" in "mcp" that .mcp.json does not list; add it to .mcp.json and .codex/config.toml, or remove it, so the agents match.`,
      );
    }

    expect(errors).toEqual([]);
  });

  it("lists every nested AGENTS.md in opencode.jsonc with a matching CLAUDE.md", () => {
    const instructions = new Set(opencode.instructions);
    const errors: string[] = [];

    for (const file of nestedAgents()) {
      if (!instructions.has(file)) {
        errors.push(
          `opencode.jsonc is missing "${file}" in "instructions"; add the path so OpenCode reads that AGENTS.md.`,
        );
      }
      const claudeFile = path.posix.join(path.posix.dirname(file), "CLAUDE.md");
      let content: string;
      try {
        content = readFileSync(path.join(ROOT, claudeFile), "utf8");
      } catch (error) {
        errors.push(
          `${claudeFile} is missing beside ${file}; add a file containing only "@AGENTS.md". (${messageOf(error)})`,
        );
        continue;
      }
      if (content.trim() !== "@AGENTS.md") {
        errors.push(
          `${claudeFile} does not contain only "@AGENTS.md" beside ${file}; replace its contents with "@AGENTS.md".`,
        );
      }
    }

    expect(errors).toEqual([]);
  });

  it("keeps skills, Codex config and OpenCode commands in step", async () => {
    const errors: string[] = [];
    const paths = new Set(codexSkillPaths(codex));
    let skills: string[];

    try {
      skills = readdirSync(SKILLS_DIR, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort();
    } catch (error) {
      expect([
        `.claude/skills cannot be read: ${messageOf(error)}; restore the skill folders, then run npm run sync:commands.`,
      ]).toEqual([]);
      return;
    }

    for (const name of skills) {
      const skillFile = `.claude/skills/${name}/SKILL.md`;
      const commandFile = `.opencode/commands/${name}.md`;
      if (!paths.has(skillFile)) {
        errors.push(
          `.codex/config.toml is missing [[skills.config]] with path = "${skillFile}"; add the entry, then run npm run sync:commands.`,
        );
      }

      let source: string;
      try {
        source = readFileSync(path.join(SKILLS_DIR, name, "SKILL.md"), "utf8");
      } catch (error) {
        errors.push(
          `${skillFile} is missing for the skill folder "${name}"; add it, then run npm run sync:commands. (${messageOf(error)})`,
        );
        continue;
      }

      let expected: string;
      try {
        expected = await commandFor(name, source);
      } catch (error) {
        errors.push(
          `${skillFile} cannot generate its OpenCode command: ${messageOf(error)}; fix its front matter, then run npm run sync:commands.`,
        );
        continue;
      }

      let actual: string;
      try {
        actual = readFileSync(path.join(COMMANDS_DIR, `${name}.md`), "utf8");
      } catch (error) {
        errors.push(
          `${commandFile} is missing the command generated from ${skillFile}; run npm run sync:commands. (${messageOf(error)})`,
        );
        continue;
      }
      if (actual !== expected) {
        errors.push(
          `${commandFile} does not equal commandFor("${name}", ${skillFile}); run npm run sync:commands.`,
        );
      }
    }

    expect(errors).toEqual([]);
  });
});
