import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";

import { format, resolveConfig } from "prettier";

import {
  Entity,
  type EntityInput,
  type Field,
  maxOf,
} from "@/lib/entity-model";

// Turns a description of a record into the files a hand-written one takes:
// generate and index give them as text, sync writes or checks them. Names are
// checked by Entity before they reach SQL or code; free text (labels, options,
// defaults) goes in only as a JSON literal.

export type GeneratedFile = { path: string; content: string };

const q = (value: unknown) => JSON.stringify(value);
const pascal = (word: string) => word[0].toUpperCase() + word.slice(1);
const column = (name: string) =>
  name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

// "contactEmail" reads "Contact email".
const title = (name: string) =>
  pascal(name.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`));

// A boolean is always true or false; anything else not required may be empty.
const nullable = (field: Field) => !field.required && field.type !== "boolean";

const SQL_TYPES: Record<Field["type"], string> = {
  text: "text",
  number: "double precision",
  boolean: "boolean",
  date: "date",
  email: "text",
  choice: "text",
};

function table({ plural, fields }: Entity): string {
  const columns = [
    ["seq", "bigint GENERATED ALWAYS AS IDENTITY"],
    ["id", "uuid PRIMARY KEY"],
    ...fields.map((field) => [
      `"${column(field.name)}"`,
      SQL_TYPES[field.type] + (nullable(field) ? "" : " NOT NULL"),
    ]),
    ["created_at", "timestamptz NOT NULL"],
  ];
  const lines = columns.map(([name, type]) => `  ${name} ${type}`);
  return `CREATE TABLE IF NOT EXISTS ${plural} (\n${lines.join(",\n")}\n);`;
}

// The Zod schema of a value as it is stored.
function stored(field: Field): string {
  const schema = {
    text: "z.string()",
    number: "z.number()",
    boolean: "z.boolean()",
    date: "z.string()",
    email: "z.string()",
    choice: `z.enum(${q(field.options)})`,
  }[field.type];
  return nullable(field) ? `${schema}.nullable()` : schema;
}

// The Zod schema of a value someone sends. A required field must be sent: its
// default only fills the form.
function sent(field: Field): string {
  const label = title(field.name);
  const max = maxOf(field);
  let schema = {
    text:
      `z.string().trim()` +
      (field.required ? `.min(1, ${q(`${label} is required`)})` : "") +
      `.max(${max}, ${q(`${label} can have at most ${max} characters`)})`,
    number: "z.number()",
    boolean: "z.boolean()",
    // Postgres has no year 0.
    date: `z.iso.date().refine((date) => !date.startsWith("0000"))`,
    email: "z.string().trim().pipe(z.email().max(254))",
    choice: `z.enum(${q(field.options)})`,
  }[field.type];
  if (field.required) return schema;
  if (field.default !== undefined) {
    schema += `.default(${q(field.default)})`;
  } else if (field.type === "boolean") {
    schema += ".default(false)";
  } else {
    schema += ".optional()";
  }
  return schema;
}

function moduleFile(entity: Entity): string {
  const { name, plural, fields } = entity;
  const One = pascal(name);
  const Many = pascal(plural);
  const selected = [
    "id",
    ...fields.map((field) => {
      const source = `"${column(field.name)}"`;
      const value =
        field.type === "date" ? `to_char(${source}, 'YYYY-MM-DD')` : source;
      return `${value} AS "${field.name}"`;
    }),
    `to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt"`,
  ];
  const columns = [
    "id",
    ...fields.map((field) => `"${column(field.name)}"`),
    "created_at",
  ];
  const params = columns.map((_, i) => `$${i + 1}`);
  const values = [
    "crypto.randomUUID()",
    ...fields.map((field) =>
      nullable(field) ? `data.${field.name} ?? null` : `data.${field.name}`,
    ),
    "new Date().toISOString()",
  ];

  return `import { io } from "next/cache";
import { z } from "zod";

import { query, type Row } from "@/lib/db";

export const ${One} = z.object({
  id: z.uuid(),
${fields.map((field) => `  ${field.name}: ${stored(field)},`).join("\n")}
  createdAt: z.string(),
});
export type ${One} = z.infer<typeof ${One}>;

export const New${One} = z.object({
${fields.map((field) => `  ${field.name}: ${sent(field)},`).join("\n")}
});
export type New${One} = z.input<typeof New${One}>;

const COLUMNS = \`${selected.join(",\n  ")}\`;

const to${One} = (row: Row): ${One} => ${One}.parse(row);

// The newest first. Reads at request time.
export async function list${Many}(limit = 100): Promise<${One}[]> {
  await io();
  const rows = await query(
    \`SELECT \${COLUMNS} FROM ${plural}
     ORDER BY created_at DESC, seq DESC LIMIT $1\`,
    [limit],
  );
  return rows.map(to${One});
}

// Validates the input, then stores and returns the new record. Throws a
// ZodError when the input is invalid.
export async function create${One}(input: unknown): Promise<${One}> {
  const data = New${One}.parse(input);
  const rows = await query(
    \`INSERT INTO ${plural} (${columns.join(", ")})
     VALUES (${params.join(", ")})
     RETURNING \${COLUMNS}\`,
    [
${values.map((value) => `      ${value},`).join("\n")}
    ],
  );
  return to${One}(rows[0]);
}
`;
}

function typesFile({ name, plural }: Entity): string {
  const One = pascal(name);
  const Many = pascal(plural);
  return `import { z } from "zod";

import { New${One}, ${One} } from "@/lib/entities/${name}";

// The contract of /api/${plural}.

export const PostRequest = New${One};
export type PostRequest = z.input<typeof PostRequest>;

// GET: the newest first.
export const ${Many}Response = z.object({ ${plural}: z.array(${One}) });
export type ${Many}Response = z.infer<typeof ${Many}Response>;

// POST: the record just created.
export const ${One}Response = z.object({ ${name}: ${One} });
export type ${One}Response = z.infer<typeof ${One}Response>;

export const ErrorResponse = z.object({
  error: z.string(),
  issues: z
    .array(
      z.looseObject({
        message: z.string(),
        path: z.array(z.union([z.string(), z.number()])),
      }),
    )
    .min(1),
});
export type ErrorResponse = { error: string; issues: z.ZodError["issues"] };
`;
}

function routeFile({ name, plural, access }: Entity): string {
  const One = pascal(name);
  const Many = pascal(plural);
  const admin = access === "admin";
  return `import type { NextRequest } from "next/server";

${admin ? `import { refuseAdmin } from "@/lib/admin";\n` : ""}import { create${One}, list${Many} } from "@/lib/entities/${name}";

import {
  type ErrorResponse,
  PostRequest,
  type ${One}Response,
  type ${Many}Response,
} from "./types";

// /api/${plural}: list them, or create one.

function badRequest(issues: ErrorResponse["issues"]): Response {
  const body: ErrorResponse = { error: "Invalid request", issues };
  return Response.json(body, { status: 400 });
}

export async function GET(): Promise<Response> {
  const body: ${Many}Response = { ${plural}: await list${Many}() };
  return Response.json(body, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: NextRequest): Promise<Response> {
${
  admin
    ? `  const refused = await refuseAdmin(
    request.headers.get("x-admin-password") ?? "",
  );
  if (refused) {
    const body: ErrorResponse = {
      error: "Forbidden",
      issues: [{ code: "custom", message: refused, path: [] }],
    };
    return Response.json(body, { status: 403 });
  }

`
    : ""
}  const json: unknown = await request.json().catch(() => null);
  const parsed = PostRequest.safeParse(json);
  if (!parsed.success) return badRequest(parsed.error.issues);

  const body: ${One}Response = { ${name}: await create${One}(parsed.data) };
  return Response.json(body, { status: 201 });
}
`;
}

// What the action reads from the form for a field.
function fromForm(field: Field): string {
  const key = q(field.name);
  if (field.type === "boolean") return `formData.get(${key}) === "on"`;
  if (field.type === "number") return `number(formData, ${key})`;
  return `text(formData, ${key})`;
}

function actionsFile({ name, plural, access, fields }: Entity): string {
  const One = pascal(name);
  const admin = access === "admin";
  const path = `/admin/${plural}`;
  const needsNumber = fields.some((field) => field.type === "number");
  const needsText = fields.some(
    (field) => field.type !== "number" && field.type !== "boolean",
  );
  return `"use server";

import { redirect } from "next/navigation";

${admin ? `import { refuseAdmin } from "@/lib/admin";\n` : ""}import { create${One}, New${One} } from "@/lib/entities/${name}";
${
  needsText
    ? `
// An empty field is left out, so its default applies.
function text(formData: FormData, key: string): string | undefined {
  const value = String(formData.get(key) ?? "").replaceAll("\\r\\n", "\\n");
  return value.trim() === "" ? undefined : value;
}
`
    : ""
}${
    needsNumber
      ? `
function number(formData: FormData, key: string): number | undefined {
  const value = String(formData.get(key) ?? "").trim();
  return value === "" ? undefined : Number(value);
}
`
      : ""
  }
// A refusal comes back in the address as the name of what was wrong, never as
// text to show.
export async function add${One}(formData: FormData): Promise<void> {
${
  admin
    ? `  const refused = await refuseAdmin(String(formData.get("password") ?? ""));
  if (refused) redirect("${path}?refused=password");

`
    : ""
}  const parsed = New${One}.safeParse({
${fields.map((field) => `    ${field.name}: ${fromForm(field)},`).join("\n")}
  });
  if (!parsed.success) {
    redirect(\`${path}?refused=\${String(parsed.error.issues[0].path[0])}\`);
  }
  await create${One}(parsed.data);
  redirect("${path}");
}
`;
}

// The form's control for a field.
function control(field: Field): string {
  const id = q(field.name);
  const label = title(field.name);
  const required = field.required ? " required" : "";
  const value =
    field.default === undefined
      ? ""
      : ` defaultValue={${q(String(field.default))}}`;
  const shared = `id=${id} name=${id}`;

  if (field.type === "boolean") {
    const checked = field.default === true ? " defaultChecked" : "";
    return `        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" ${shared}${checked} />
          ${label}
        </label>`;
  }

  let input: string;
  if (field.type === "choice") {
    const options = field.options!.map(
      (option) =>
        `            <NativeSelectOption value={${q(option)}}>{${q(option)}}</NativeSelectOption>`,
    );
    input = `<NativeSelect ${shared}${required}${value || ' defaultValue=""'}>
            <NativeSelectOption value="">Choose…</NativeSelectOption>
${options.join("\n")}
          </NativeSelect>`;
  } else if (field.multiline) {
    input = `<Textarea ${shared} maxLength={${maxOf(field)}}${required}${value} />`;
  } else {
    const type = {
      text: ` maxLength={${maxOf(field)}}`,
      number: ` type="number" step="any"`,
      date: ` type="date"`,
      email: ` type="email" maxLength={254}`,
    }[field.type];
    input = `<Input ${shared}${type}${required}${value} />`;
  }
  return `        <div className="space-y-1">
          <label htmlFor=${id} className="text-sm font-medium">
            ${label}
          </label>
          ${input}
        </div>`;
}

function pageFile(entity: Entity): string {
  const { name, plural, label, access, fields } = entity;
  const One = pascal(name);
  const Many = pascal(plural);
  const admin = access === "admin";
  const has = (test: (field: Field) => boolean) => fields.some(test);
  const imports = [
    `import { PendingButton } from "@/components/pending-button";`,
    (admin ||
      has((f) => !["boolean", "choice"].includes(f.type) && !f.multiline)) &&
      `import { Input } from "@/components/ui/input";`,
    has((f) => f.type === "choice") &&
      `import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";`,
    `import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";`,
    has((f) => f.multiline === true) &&
      `import { Textarea } from "@/components/ui/textarea";`,
    admin && `import { config } from "@/lib/config";`,
    `import { list${Many} } from "@/lib/entities/${name}";`,
  ].filter(Boolean);
  const labels = fields.map((f) => `  ${f.name}: ${q(title(f.name))},`);
  const cells = fields.map((field) => {
    const value = `row.${field.name}`;
    const shown =
      field.type === "boolean"
        ? `${value} ? "Yes" : "No"`
        : nullable(field)
          ? `${value} ?? "—"`
          : value;
    return `              <TableCell className="max-w-80 break-words whitespace-normal">
                {${shown}}
              </TableCell>`;
  });

  return `import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

${imports.join("\n")}

import { add${One} } from "./actions";

export const metadata: Metadata = {
  title: ${q(label)},
};

const LABELS: Record<string, string> = {
${labels.join("\n")}
};

type Props = {
  searchParams: Promise<{ refused?: string | string[] }>;
};

export default function ${Many}Page({ searchParams }: Props) {
  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-semibold tracking-tight">{${q(label)}}</h1>
      <Suspense
        fallback={<div className="h-48 animate-pulse rounded-xl bg-muted" />}
      >
        <Records searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Records({ searchParams }: Props) {
  await connection();
  const { refused } = await searchParams;
  const rows = await list${Many}();

  return (
    <>
      {refused ? (
        <p role="alert" className="text-sm text-destructive">
          {refused === "password"
            ? "The admin password was refused. Check it, or try again later."
            : \`It wasn't saved. Check \${LABELS[String(refused)] ?? "the form"}.\`}
        </p>
      ) : null}
      <form action={add${One}} className="max-w-md space-y-4">
${fields.map(control).join("\n")}
${
  admin
    ? `        {config.isProduction ? (
          <div className="space-y-1">
            <label htmlFor="password" className="text-sm font-medium">
              Admin password
            </label>
            <Input id="password" name="password" type="password" required />
          </div>
        ) : null}
`
    : ""
}        <PendingButton label="Add" busy="Adding…" />
      </form>
      <Table>
        <TableHeader>
          <TableRow>
${fields.map((f) => `            <TableHead>{LABELS.${f.name}}</TableHead>`).join("\n")}
            <TableHead>Added (UTC)</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id}>
${cells.join("\n")}
              <TableCell className="text-muted-foreground tabular-nums">
                {row.createdAt.slice(0, 16).replace("T", " ")}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  );
}
`;
}

// A value the field accepts, for the generated test.
function sample(field: Field): unknown {
  return {
    text: "Sample".slice(0, maxOf(field)),
    number: 1,
    boolean: true,
    date: "2026-01-31",
    email: "someone@example.com",
    choice: field.options?.[0],
  }[field.type];
}

function testFile({ name, plural, fields }: Entity): string {
  const One = pascal(name);
  const Many = pascal(plural);
  const required = fields.filter((field) => field.required);
  const valid = required.map((f) => `  ${f.name}: ${q(sample(f))},`);
  const first = required[0].name;

  return `import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { GET, POST } from "../route";
import { ErrorResponse, ${One}Response, ${Many}Response } from "../types";

const URL = "http://localhost/api/${plural}";

function post(body: object): NextRequest {
  return new NextRequest(URL, { method: "POST", body: JSON.stringify(body) });
}

const valid = {
${valid.join("\n")}
};

describe("/api/${plural}", () => {
  it("creates a record from the required fields", async () => {
    const res = await POST(post(valid));
    expect(res.status).toBe(201);
    const { ${name}: record } = ${One}Response.parse(await res.json());
    expect(record).toMatchObject(valid);
    const list = ${Many}Response.parse(await (await GET()).json());
    expect(list.${plural}).toContainEqual(record);
  });

  it("is refused without ${first}", async () => {
    const res = await POST(post({ ...valid, ${first}: undefined }));
    expect(res.status).toBe(400);
    const body = ErrorResponse.parse(await res.json());
    expect(body.issues[0].path).toEqual([${q(first)}]);
  });
});
`;
}

export function generate(input: EntityInput): GeneratedFile[] {
  const entity = Entity.parse(input);
  const { name, plural } = entity;
  const file = (path: string, content: string) => ({ path, content });
  return [
    file(`src/lib/entities/${name}.sql`, `${table(entity)}\n`),
    file(`src/lib/entities/${name}.ts`, moduleFile(entity)),
    file(`src/app/api/${plural}/route.ts`, routeFile(entity)),
    file(`src/app/api/${plural}/types.ts`, typesFile(entity)),
    file(`src/app/admin/${plural}/page.tsx`, pageFile(entity)),
    file(`src/app/admin/${plural}/actions.ts`, actionsFile(entity)),
    file(`src/app/api/${plural}/__tests__/route.test.ts`, testFile(entity)),
  ];
}

// The 2 files the hand-written code imports, for every entity together.
export function index(inputs: EntityInput[]): GeneratedFile[] {
  const entities = inputs.map((input) => Entity.parse(input));
  // A repeat would overwrite the other's files and skip its table.
  for (const key of ["name", "plural"] as const) {
    const values = entities.map((entity) => entity[key]);
    const twice = values.find((value, i) => values.indexOf(value) !== i);
    if (twice) throw new Error(`Two entities have the ${key} "${twice}".`);
  }
  const tables = entities.map((entity) => `  \`${table(entity)}\`,`);
  const pages = entities.map(
    ({ plural, label }) =>
      `  { href: "/admin/${plural}", label: ${q(label)} },`,
  );
  return [
    {
      path: "src/lib/entities/tables.ts",
      content: `export const TABLES: readonly string[] = [\n${tables.join("\n")}\n];\n`,
    },
    {
      path: "src/lib/entities/pages.ts",
      content: `export const PAGES: readonly { href: string; label: string }[] = [\n${pages.join("\n")}\n];\n`,
    },
  ];
}

// Where generated files live, so where one without a description is looked for.
const GENERATED_IN = ["src/lib/entities", "src/app/api", "src/app/admin"];

const firstLine = (source: string) =>
  `Generated from content/entities/${source} by npm run generate. Do not edit.`;

// A file whose first line is one firstLine() writes.
const IS_GENERATED =
  /^(\/\/|--) Generated from content\/entities\/([a-z]+\.json)? by npm run generate\. Do not edit\.\r?\n/;

// A planned file as it goes on disk: its first line, then Prettier's format.
// Prettier has no parser for SQL.
async function finished(
  { path, content }: GeneratedFile,
  source: string,
  root: string,
): Promise<GeneratedFile> {
  if (path.endsWith(".sql")) {
    return { path, content: `-- ${firstLine(source)}\n${content}` };
  }
  const filepath = join(root, path);
  const options = await resolveConfig(filepath);
  const text = `// ${firstLine(source)}\n${content}`;
  return { path, content: await format(text, { ...options, filepath }) };
}

const absent = (error: unknown) =>
  error instanceof Error && "code" in error && error.code === "ENOENT";

async function readIfThere(file: string): Promise<string | undefined> {
  try {
    return await readFile(file, "utf8");
  } catch (error) {
    if (absent(error)) return undefined;
    throw error;
  }
}

// The generated files on disk, as paths from root, sorted.
async function generatedFiles(root: string): Promise<string[]> {
  const found: string[] = [];
  for (const folder of GENERATED_IN) {
    const entries = await readdir(join(root, folder), {
      recursive: true,
      withFileTypes: true,
    }).catch((error: unknown) => {
      if (absent(error)) return [];
      throw error;
    });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const file = join(entry.parentPath, entry.name);
      if (IS_GENERATED.test(await readFile(file, "utf8"))) {
        found.push(relative(root, file));
      }
    }
  }
  return found.sort();
}

export type Difference = {
  path: string;
  reason: "differs" | "missing" | "orphan";
};

export type SyncResult = {
  written: string[];
  removed: string[];
  // How the disk differed from the descriptions when sync began.
  differing: Difference[];
};

// Makes the generated files under root match the descriptions. With check, it
// only says what differs. It never writes over a file without its first line.
export async function sync(
  descriptions: EntityInput[],
  { root, check }: { root: string; check: boolean },
): Promise<SyncResult> {
  // First: it refuses 2 entities that would share files.
  const indexed = index(descriptions);
  const planned = await Promise.all([
    ...descriptions.flatMap((description) => {
      const source = `${Entity.parse(description).name}.json`;
      return generate(description).map((file) => finished(file, source, root));
    }),
    ...indexed.map((file) => finished(file, "", root)),
  ]);

  const differing: Difference[] = [];
  const changed: GeneratedFile[] = [];
  const handWritten: string[] = [];
  for (const file of planned) {
    const current = await readIfThere(join(root, file.path));
    if (current === file.content) continue;
    changed.push(file);
    if (current !== undefined && !IS_GENERATED.test(current)) {
      handWritten.push(file.path);
    }
    differing.push({
      path: file.path,
      reason: current === undefined ? "missing" : "differs",
    });
  }
  const paths = new Set(planned.map((file) => file.path));
  const orphans = (await generatedFiles(root)).filter((p) => !paths.has(p));
  differing.push(
    ...orphans.map((path) => ({ path, reason: "orphan" as const })),
  );
  if (check) return { written: [], removed: [], differing };
  if (handWritten.length) {
    throw new Error(
      `Not overwriting hand-written files: ${handWritten.join(", ")}. Rename the entity, or move them.`,
    );
  }

  for (const { path, content } of changed) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), content);
  }
  for (const path of orphans) await rm(join(root, path));
  return {
    written: changed.map((file) => file.path),
    removed: orphans,
    differing,
  };
}
