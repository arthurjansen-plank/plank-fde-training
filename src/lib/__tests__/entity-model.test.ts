import { describe, expect, it } from "vitest";

import { Entity } from "@/lib/entity-model";

const vendor = {
  name: "vendor",
  plural: "vendors",
  label: "Vendors",
  access: "admin",
  fields: [{ name: "companyName", type: "text", required: true }],
};

// The message a description is refused with, with these fields added.
function refusal(...fields: object[]): string {
  const result = Entity.safeParse({
    ...vendor,
    fields: [...vendor.fields, ...fields],
  });
  return result.success ? "" : result.error.issues[0].message;
}

describe("Entity", () => {
  it("accepts every field type with its options", () => {
    expect(
      refusal(
        { name: "notes", type: "text", max: 50, multiline: true },
        { name: "rating", type: "number", default: 3 },
        { name: "active", type: "boolean", default: true },
        { name: "since", type: "date", default: "2026-01-31" },
        { name: "email", type: "email" },
        { name: "tier", type: "choice", options: ["a", "b"], default: "b" },
      ),
    ).toBe("");
  });

  it("refuses a description with no required field", () => {
    const result = Entity.safeParse({
      ...vendor,
      fields: [{ name: "companyName", type: "text" }],
    });
    expect(result.error?.issues[0].message).toMatch(/companyName.*required/);
  });

  it("refuses a field named twice", () => {
    expect(refusal({ name: "companyName", type: "number" })).toMatch(
      /companyName.*twice/,
    );
  });

  it("refuses a default outside its options", () => {
    const tier = { name: "tier", type: "choice", options: ["a", "b"] };
    expect(refusal({ ...tier, default: "c" })).toMatch(/tier.*default/);
  });

  it.each([
    [{ name: "rating", type: "number", max: 5 }, /rating.*max/],
    [{ name: "since", type: "date", multiline: true }, /since.*multiline/],
    [{ name: "email", type: "email", options: ["a"] }, /email.*options/],
    [{ name: "tier", type: "choice" }, /tier.*options/],
    [{ name: "tier", type: "choice", options: ["a", "a"] }, /tier.*twice/],
    [{ name: "rating", type: "number", default: "3" }, /rating.*default/],
    [{ name: "since", type: "date", default: "soon" }, /since.*default/],
    [{ name: "code", type: "text", max: 2, default: "abc" }, /code.*default/],
    [{ name: "createdAt", type: "date" }, /createdAt.*taken/],
    [{ name: "password", type: "text" }, /password.*taken/],
    [{ name: "code", type: "text", default: "a".repeat(201) }, /code.*default/],
    [{ name: "since", type: "date", default: "0000-01-01" }, /since.*default/],
  ])("refuses the field %o", (field, message) => {
    expect(refusal(field)).toMatch(message);
  });

  it.each([
    { name: "Vendor" },
    { name: "tables" },
    { plural: "vendor-list" },
    { plural: "vendor" },
    { plural: "references" },
    { access: "everyone" },
    { fields: [] },
    { fields: [{ name: "company_name", type: "text", required: true }] },
  ])("refuses the entity with %o", (change) => {
    expect(Entity.safeParse({ ...vendor, ...change }).success).toBe(false);
  });
});
