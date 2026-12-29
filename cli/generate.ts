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

const root = fileURLToPath(new URL("..", import.meta.url));
const FOLDER = "content/entities";

async function description(name: string): Promise<Entity> {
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
  if (parsed.success) return parsed.data;
  const issues = parsed.error.issues.map((issue) =>
    [issue.path.join("."), issue.message].filter(Boolean).join(": "),
  );
  throw new Error(`${path}: ${issues.join("; ")}`);
}

// No folder yet means no descriptions: only the index is generated.
async function descriptions(): Promise<Entity[]> {
  const names = await readdir(join(root, FOLDER)).catch((error: unknown) => {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return [];
    }
    throw error;
  });
  const json = names.filter((name) => name.endsWith(".json")).sort();
  return Promise.all(json.map(description));
}

async function main() {
  const { values } = parseArgs({ options: { check: { type: "boolean" } } });
  const check = values.check === true;
  const result = await sync(await descriptions(), { root, check });

  if (check) {
    for (const { path, reason } of result.differing) {
      console.log(`${reason} ${path}`);
    }
    console.log(`${result.differing.length} to fix`);
    if (result.differing.length) process.exitCode = 1;
    return;
  }
  for (const path of result.written) console.log(`wrote ${path}`);
  for (const path of result.removed) console.log(`removed ${path}`);
  console.log(
    `${result.written.length} written, ${result.removed.length} removed`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
