// Claude Code, Codex and OpenCode each read their own config files. These checks fail when one of
// them drifts from the others, and each failure says which file to fix.
import { existsSync, globSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import JSON5 from "json5";
import { parse as parseToml } from "smol-toml";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { commandFor, COMMANDS_DIR, SKILLS_DIR } from "../sync-commands.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const read = (file: string) => readFileSync(path.join(ROOT, file), "utf8");

// Parsing the whole file, not matching lines, so a file an agent can't load fails here first.
const claude = z
  .object({ mcpServers: z.record(z.string(), z.unknown()) })
  .parse(JSON.parse(read(".mcp.json")));
const codex = z
  .object({
    mcp_servers: z.record(z.string(), z.unknown()),
    skills: z.object({ config: z.array(z.object({ path: z.string() })) }),
  })
  .parse(parseToml(read(".codex/config.toml")));
const opencode = z
  .object({
    instructions: z.array(z.string()),
    mcp: z.record(z.string(), z.unknown()),
  })
  .parse(JSON5.parse(read("opencode.jsonc")));

const sorted = (record: Record<string, unknown>) => Object.keys(record).sort();

describe("the 3 agents' configs", () => {
  it("name the same MCP servers as .mcp.json", () => {
    const servers = sorted(claude.mcpServers);
    expect(
      sorted(codex.mcp_servers),
      ".codex/config.toml [mcp_servers.*]",
    ).toEqual(servers);
    expect(sorted(opencode.mcp), 'opencode.jsonc "mcp"').toEqual(servers);
  });

  it("give every folder AGENTS.md to OpenCode, with a CLAUDE.md that imports it", () => {
    const nested = globSync("*/**/AGENTS.md", {
      cwd: ROOT,
      exclude: (name) => ["node_modules", ".next", ".git"].includes(name),
    }).sort();
    expect(nested.length).toBeGreaterThan(0);
    for (const file of nested) {
      expect(
        opencode.instructions,
        `add "${file}" to opencode.jsonc's instructions`,
      ).toContain(file);
      const claudeFile = path.join(path.dirname(file), "CLAUDE.md");
      expect(
        existsSync(path.join(ROOT, claudeFile)),
        `add ${claudeFile} with "@AGENTS.md"`,
      ).toBe(true);
      expect(read(claudeFile).trim(), claudeFile).toBe("@AGENTS.md");
    }
  });

  it("give every skill to Codex and to OpenCode, as npm run sync:commands writes it", async () => {
    const skills = readdirSync(SKILLS_DIR, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    expect(
      codex.skills.config.map((entry) => entry.path).sort(),
      ".codex/config.toml [[skills.config]]",
    ).toEqual(skills.map((name) => `.claude/skills/${name}/SKILL.md`));
    expect(
      readdirSync(COMMANDS_DIR).sort(),
      ".opencode/commands: run npm run sync:commands",
    ).toEqual(skills.map((name) => `${name}.md`));
    for (const name of skills) {
      const source = readFileSync(
        path.join(SKILLS_DIR, name, "SKILL.md"),
        "utf8",
      );
      expect(
        readFileSync(path.join(COMMANDS_DIR, `${name}.md`), "utf8"),
        `.opencode/commands/${name}.md is stale: run npm run sync:commands`,
      ).toBe(await commandFor(name, source));
    }
  });
});
