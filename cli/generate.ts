// Writes the files of each entity described in content/entities/:
//   npm run generate
//   npm run generate -- --check
// --check writes nothing, and exits 1 when a generated file differs from its
// description, is missing, or has no description.
// Thin wrapper around sync() in src/lib/entity-generator.ts.

import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { sync } from "@/lib/entity-generator";
import { Entity } from "@/lib/entity-model";

const FOLDER = "content/entities";

async function description(root: string, name: string): Promise<Entity> {
  const path = `${FOLDER}/${name}`;
  const text = await readFile(join(root, path), "utf8");
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`${path}: ${reason}`);
  }
  const parsed = Entity.safeParse(json);
  if (parsed.success) {
    // The generated files' first line names this file.
    const expected = `${parsed.data.name}.json`;
    if (name === expected) return parsed.data;
    throw new Error(`${path}: name it ${expected}, after its entity`);
  }
  const issues = parsed.error.issues.map((issue) =>
    [issue.path.join("."), issue.message].filter(Boolean).join(": "),
  );
  throw new Error(`${path}: ${issues.join("; ")}`);
}

// No folder yet means no descriptions: only the index is generated.
async function descriptions(root: string): Promise<Entity[]> {
  const names = await readdir(join(root, FOLDER)).catch((error: unknown) => {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return [];
    }
    throw error;
  });
  const json = names.filter((name) => name.endsWith(".json")).sort();
  return Promise.all(json.map((name) => description(root, name)));
}

// Returns the exit code.
export async function run(argv: string[], root: string): Promise<number> {
  const { values } = parseArgs({
    args: argv,
    options: { check: { type: "boolean" } },
  });
  const check = values.check === true;
  const result = await sync(await descriptions(root), { root, check });

  if (check) {
    for (const { path, reason } of result.differing) {
      console.log(`${reason} ${path}`);
    }
    console.log(`${result.differing.length} to fix`);
    return result.differing.length ? 1 : 0;
  }
  for (const path of result.written) console.log(`wrote ${path}`);
  for (const path of result.removed) console.log(`removed ${path}`);
  console.log(
    `${result.written.length} written, ${result.removed.length} removed`,
  );
  return 0;
}

// Only as a command: a test imports run.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL("..", import.meta.url));
  run(process.argv.slice(2), root).then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(1);
    },
  );
}
