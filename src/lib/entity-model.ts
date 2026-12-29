import { z } from "zod";

// The description of a record that src/lib/entity-generator.ts turns into
// files. Its names become SQL identifiers, TypeScript names and paths, so
// they are checked strictly here. This file has no database code.

export const FIELD_TYPES = [
  "text",
  "number",
  "boolean",
  "date",
  "email",
  "choice",
] as const;

const Field = z.strictObject({
  name: z.string().regex(/^[a-z][a-zA-Z0-9]*$/, "A field name is camelCase."),
  type: z.enum(FIELD_TYPES),
  required: z.boolean().optional(),
  max: z.number().int().positive().optional(),
  multiline: z.boolean().optional(),
  options: z
    .array(z.string().trim().min(1))
    .min(1, "A field's options can't be empty.")
    .optional(),
  default: z.union([z.string(), z.number(), z.boolean()]).optional(),
});
export type Field = z.infer<typeof Field>;

// Names the generated files already use: the id and created_at columns, the
// ordering column and the admin form's password.
const TAKEN_FIELDS = new Set(["id", "createdAt", "seq", "password"]);

// Entity names that would overwrite an index file or hide a name the
// generated code uses.
const TAKEN_NAMES = new Set([
  "tables",
  "pages",
  "date",
  "error",
  "number",
  "promise",
  "response",
  "row",
  "string",
]);

// Words Postgres won't take as an unquoted table name.
const RESERVED = new Set(
  `all analyse analyze and any array as asc asymmetric authorization binary
  both case cast check collate collation column concurrently constraint create
  cross default deferrable desc distinct do else end except false fetch for
  foreign freeze from full grant group having ilike in initially inner
  intersect into is isnull join lateral leading left like limit localtime
  localtimestamp natural not notnull null offset on only or order outer
  overlaps placing primary references returning right select similar some
  symmetric table tablesample then to trailing true union unique user using
  variadic verbose when where window with`.split(/\s+/),
);

// How long a text may be when its field doesn't say.
const MAX_TEXT = 200;
const MAX_MULTILINE = 2000;

export const maxOf = (field: Field) =>
  field.max ?? (field.multiline ? MAX_MULTILINE : MAX_TEXT);

// Why a field's default doesn't fit it, if it doesn't.
function badDefault(field: Field) {
  const { type, options, default: value } = field;
  if (value === undefined) return undefined;
  if (type === "number") return typeof value !== "number" && "is not a number";
  if (type === "boolean")
    return typeof value !== "boolean" && "is not true or false";
  if (typeof value !== "string") return "is not text";
  if (type === "choice")
    return !options?.includes(value) && "is not one of its options";
  if (type === "date") {
    // Postgres has no year 0.
    const real =
      z.iso.date().safeParse(value).success && !value.startsWith("0000");
    return !real && "is not a YYYY-MM-DD date";
  }
  if (type === "email")
    return !z.email().safeParse(value).success && "is not an email address";
  return value.length > maxOf(field) && "is longer than its max";
}

const lowercase = z.string().regex(/^[a-z]+$/, "Use lowercase letters only.");

export const Entity = z
  .strictObject({
    name: lowercase,
    plural: lowercase,
    label: z.string().trim().min(1),
    // Who may create one.
    access: z.enum(["admin", "public"]),
    fields: z.array(Field).min(1, "An entity needs a required field."),
  })
  .superRefine((entity, context) => {
    const refuse = (message: string) =>
      context.addIssue({ code: "custom", message });

    if (TAKEN_NAMES.has(entity.name)) {
      refuse(`The name "${entity.name}" is taken by the generated code.`);
    }
    if (entity.name === entity.plural) {
      refuse(`The name and the plural are both "${entity.name}".`);
    }

    if (RESERVED.has(entity.plural)) {
      refuse(`The plural "${entity.plural}" is a reserved word in SQL.`);
    }

    const seen = new Set<string>();
    for (const field of entity.fields) {
      const { name, type, options } = field;
      if (seen.has(name)) refuse(`Field "${name}" is named twice.`);
      seen.add(name);
      if (TAKEN_FIELDS.has(name)) refuse(`Field name "${name}" is taken.`);
      for (const option of ["max", "multiline"] as const) {
        if (field[option] !== undefined && type !== "text") {
          refuse(`Field "${name}": only a text field takes ${option}.`);
        }
      }
      if (type === "choice" && !options) {
        refuse(`Field "${name}": a choice needs options.`);
      }
      if (type !== "choice" && options) {
        refuse(`Field "${name}": only a choice takes options.`);
      }
      if (options && new Set(options).size !== options.length) {
        refuse(`Field "${name}": an option is listed twice.`);
      }
      const reason = badDefault(field);
      if (reason) refuse(`Field "${name}": its default ${reason}.`);
    }

    if (!entity.fields.some((field) => field.required)) {
      const names = entity.fields.map((field) => field.name).join(", ");
      refuse(`None of the fields (${names}) is required: mark at least one.`);
    }
  });
export type Entity = z.infer<typeof Entity>;
export type EntityInput = z.input<typeof Entity>;
