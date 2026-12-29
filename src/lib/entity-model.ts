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

// Why a field's default doesn't fit it, if it doesn't.
function badDefault({ type, max, options, default: value }: Field) {
  if (value === undefined) return undefined;
  if (type === "number") return typeof value !== "number" && "is not a number";
  if (type === "boolean")
    return typeof value !== "boolean" && "is not true or false";
  if (typeof value !== "string") return "is not text";
  if (type === "choice")
    return !options?.includes(value) && "is not one of its options";
  if (type === "date")
    return !z.iso.date().safeParse(value).success && "is not a YYYY-MM-DD date";
  if (type === "email")
    return !z.email().safeParse(value).success && "is not an email address";
  return max !== undefined && value.length > max && "is longer than its max";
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
