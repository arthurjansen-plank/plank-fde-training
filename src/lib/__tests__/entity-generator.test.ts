import { existsSync } from "node:fs";
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { check as isFormatted } from "prettier";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { generate, index, sync } from "@/lib/entity-generator";
import type { EntityInput } from "@/lib/entity-model";

import { run } from "../../../cli/generate";

const vendor: EntityInput = {
  name: "vendor",
  plural: "vendors",
  label: 'Vendors "and" suppliers',
  access: "admin",
  fields: [
    { name: "companyName", type: "text", required: true, max: 80 },
    { name: "contactEmail", type: "email" },
    { name: "order", type: "number" },
    { name: "active", type: "boolean", default: true },
    { name: "since", type: "date" },
    { name: "tier", type: "choice", options: ["gold", "it's ok"] },
    { name: "notes", type: "text", multiline: true },
  ],
};

function files(entity: EntityInput) {
  return new Map(generate(entity).map((f) => [f.path, f.content]));
}

describe("generate", () => {
  it("generates the table, module, route, page and test of a vendor", () => {
    const out = files(vendor);
    expect([...out.keys()]).toEqual([
      "src/lib/entities/vendor.sql",
      "src/lib/entities/vendor.ts",
      "src/app/api/vendors/route.ts",
      "src/app/api/vendors/types.ts",
      "src/app/admin/vendors/page.tsx",
      "src/app/admin/vendors/actions.ts",
      "src/app/api/vendors/__tests__/route.test.ts",
    ]);

    const table = out.get("src/lib/entities/vendor.sql")!;
    expect(table).toContain("CREATE TABLE IF NOT EXISTS vendors (");
    for (const column of [
      /id\s+uuid PRIMARY KEY/,
      /"company_name"\s+text NOT NULL/,
      /"contact_email"\s+text,/,
      /"order"\s+double precision/,
      /"active"\s+boolean NOT NULL/,
      /"since"\s+date/,
      /"tier"\s+text/,
      /"notes"\s+text/,
      /created_at\s+timestamptz NOT NULL/,
    ]) {
      expect(table).toMatch(column);
    }

    const source = out.get("src/lib/entities/vendor.ts")!;
    expect(source).toContain("$1");
    expect(source).toContain("export const Vendor = z.object(");
    expect(source).toContain("export const NewVendor = z.object(");
    expect(source).toContain("rows.map(toVendor)");
    expect(out.get("src/app/api/vendors/route.ts")).toContain("400");
    expect(out.get("src/app/admin/vendors/page.tsx")).toContain(
      'name="companyName"',
    );
  });

  it("asks for the admin password only when access is admin", () => {
    for (const path of [
      "src/app/api/vendors/route.ts",
      "src/app/admin/vendors/actions.ts",
    ]) {
      expect(files(vendor).get(path)).toContain("refuseAdmin(");
      expect(files({ ...vendor, access: "public" }).get(path)).not.toContain(
        "refuseAdmin",
      );
    }
  });

  it.each(["case", "new", "list", "res", "post"])(
    "keeps the generated test valid for an entity named %s",
    (name) => {
      const out = files({ ...vendor, name, plural: `${name}s` });
      const test = out.get(`src/app/api/${name}s/__tests__/route.test.ts`);
      expect(test).toContain(`const { ${name}: record } =`);
      expect(test).toContain("expect(record).toMatchObject(valid)");
    },
  );

  it("refuses a description the model refuses", () => {
    expect(() => generate({ ...vendor, plural: "x; DROP TABLE y" })).toThrow();
  });
});

describe("index", () => {
  it("returns the table statements and the pages", () => {
    const [tables, pages] = index([vendor]);
    expect(tables.path).toBe("src/lib/entities/tables.ts");
    expect(tables.content).toContain("CREATE TABLE IF NOT EXISTS vendors (");
    expect(pages.path).toBe("src/lib/entities/pages.ts");
    expect(pages.content).toContain('href: "/admin/vendors"');
    expect(pages.content).toContain(JSON.stringify(vendor.label));
  });

  it("refuses 2 entities with one name or plural", () => {
    expect(() => index([vendor, { ...vendor, plural: "sellers" }])).toThrow(
      'name "vendor"',
    );
    expect(() => index([vendor, { ...vendor, name: "seller" }])).toThrow(
      'plural "vendors"',
    );
  });
});

describe("sync", () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "entities-"));
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  const seller: EntityInput = { ...vendor, name: "seller", plural: "sellers" };
  const planned = [...generate(vendor), ...index([vendor])].map((f) => f.path);
  const read = (path: string) => readFile(join(root, path), "utf8");
  const write = () => sync([vendor], { root, check: false });
  const inspect = () => sync([vendor], { root, check: true });

  it("writes each planned file, formatted, with its first line", async () => {
    const result = await write();
    expect(result.written).toEqual(planned);
    expect(result.removed).toEqual([]);

    const line =
      "Generated from content/entities/vendor.json by npm run generate. Do not edit.";
    for (const path of planned) {
      const content = await read(path);
      const first = content.split("\n")[0];
      if (path.endsWith(".sql")) {
        expect(first).toBe(`-- ${line}`);
        continue;
      }
      expect(first).toBe(
        /(tables|pages)\.ts$/.test(path)
          ? "// Generated from content/entities/ by npm run generate. Do not edit."
          : `// ${line}`,
      );
      expect(await isFormatted(content, { filepath: path })).toBe(true);
    }
  });

  it("checks clean right after a write", async () => {
    await write();
    const clean = { written: [], removed: [], differing: [] };
    expect(await inspect()).toEqual(clean);
    expect(await write()).toEqual(clean);
  });

  it("finds a hand edit as differing", async () => {
    await write();
    const path = "src/lib/entities/vendor.ts";
    const edited = `${await read(path)}// by hand\n`;
    await writeFile(join(root, path), edited);

    expect((await inspect()).differing).toEqual([{ path, reason: "differs" }]);
    expect(await read(path)).toBe(edited);
  });

  it("finds a deleted file as missing", async () => {
    await write();
    const path = "src/app/api/vendors/route.ts";
    await rm(join(root, path));

    expect((await inspect()).differing).toEqual([{ path, reason: "missing" }]);
  });

  it("removes a generated file whose description is gone, and keeps a hand-written one", async () => {
    await sync([vendor, seller], { root, check: false });
    const kept = "src/app/api/sellers/notes.ts";
    await writeFile(join(root, kept), "export const note = 1;\n");
    const gone = generate(seller)
      .map((f) => f.path)
      .sort();

    const found = await inspect();
    expect(
      found.differing.filter((d) => d.reason === "orphan").map((d) => d.path),
    ).toEqual(gone);
    expect(existsSync(join(root, gone[0]))).toBe(true);

    expect((await write()).removed).toEqual(gone);
    for (const path of gone) expect(existsSync(join(root, path))).toBe(false);
    expect(existsSync(join(root, kept))).toBe(true);
    expect((await inspect()).differing).toEqual([]);
  });

  it("writes nothing with check", async () => {
    const result = await inspect();
    expect(result.written).toEqual([]);
    expect(result.differing).toEqual(
      planned.map((path) => ({ path, reason: "missing" })),
    );
    expect(await readdir(root)).toEqual([]);
  });

  it("refuses to overwrite a hand-written file, and writes nothing", async () => {
    const path = "src/app/api/vendors/route.ts";
    const hand = "export const note = 1;\n";
    await mkdir(join(root, "src/app/api/vendors"), { recursive: true });
    await writeFile(join(root, path), hand);

    await expect(write()).rejects.toThrow(path);
    expect(await read(path)).toBe(hand);
    expect(existsSync(join(root, "src/lib"))).toBe(false);
  });
});

describe("npm run generate", () => {
  let root: string;
  let lines: string[];

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "generate-"));
    lines = [];
    vi.spyOn(console, "log").mockImplementation((line: string) => {
      lines.push(line);
    });
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await rm(root, { recursive: true, force: true });
  });

  const describeAs = async (file: string, entity: object) => {
    await mkdir(join(root, "content/entities"), { recursive: true });
    const path = join(root, "content/entities", file);
    await writeFile(path, JSON.stringify(entity));
  };

  it("generates only the index without a descriptions folder", async () => {
    expect(await run([], root)).toBe(0);
    expect(lines).toEqual([
      "wrote src/lib/entities/tables.ts",
      "wrote src/lib/entities/pages.ts",
      "2 written, 0 removed",
    ]);
  });

  it("exits 1 with --check only when something differs", async () => {
    await describeAs("vendor.json", vendor);
    expect(await run(["--check"], root)).toBe(1);
    expect(lines).toContain("missing src/lib/entities/vendor.ts");
    expect(lines.at(-1)).toBe("9 to fix");

    expect(await run([], root)).toBe(0);
    lines = [];
    expect(await run(["--check"], root)).toBe(0);
    expect(lines).toEqual(["0 to fix"]);
  });

  it("names the file and the issue of a refused description", async () => {
    await describeAs("vendor.json", { ...vendor, plural: "Not OK" });
    await expect(run([], root)).rejects.toThrow(
      /^content\/entities\/vendor\.json: plural: /,
    );
  });

  it("refuses a description not named after its entity", async () => {
    await describeAs("suppliers.json", vendor);
    await expect(run([], root)).rejects.toThrow(
      "content/entities/suppliers.json: name it vendor.json",
    );
  });
});
