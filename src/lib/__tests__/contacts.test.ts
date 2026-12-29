import { beforeEach, describe, expect, it } from "vitest";

import { contactTools, findContacts, upsertContacts } from "@/lib/contacts";
import { query } from "@/lib/db";
import { type Contact, fromDocument, fromLogin } from "@/lib/unified";
import { ACME_INVOICE, DAMAGED_DELIVERY } from "@/test/documents";

const sender = (from: string) =>
  fromDocument("email", { ...DAMAGED_DELIVERY, from }, "inbox") as Contact;

const ids = async () =>
  (await query("SELECT id FROM contacts ORDER BY id")).map((row) => row.id);

beforeEach(async () => {
  await query("DELETE FROM contacts");
});

describe("upsertContacts", () => {
  it("stores a sender whose document holds a NUL character", async () => {
    const contact = fromDocument(
      "email",
      {
        ...DAMAGED_DELIVERY,
        from: "Ana <ana@acme.com>",
        subject: "Bad\u0000byte",
      },
      "inbox",
    ) as Contact;
    await upsertContacts([contact]);
    const [row] = await findContacts(["ana@acme.com"]);
    expect(row.raw.subject).toBe("Badbyte");
  });

  it("a sender seen twice is one row", async () => {
    await upsertContacts([sender("Ana <ANA@Acme.com>")]);
    await upsertContacts([sender("Ana <ANA@Acme.com>")]);
    expect(await ids()).toEqual(["email:ana@acme.com"]);
  });

  it("takes the same sender twice in one call", async () => {
    await upsertContacts([
      sender("Ana <ana@acme.com>"),
      sender("ana@acme.com"),
    ]);
    expect(await findContacts(["ana"])).toMatchObject([{ name: "Ana" }]);
  });

  it("keeps the stored value of a field the new copy lacks", async () => {
    await upsertContacts([sender("Ana <ana@acme.com>")]);
    await upsertContacts([sender("ana@acme.com")]);
    expect(await findContacts(["ana"])).toMatchObject([
      { name: "Ana", email: "ana@acme.com" },
    ]);
  });

  it("with keepKnown, a new copy fills blanks but never changes a known detail", async () => {
    await upsertContacts([sender("Ana <ana@acme.com>")]);
    await upsertContacts(
      [sender("Mallory <ana@acme.com>"), sender("Eve <ana@acme.com>")],
      { keepKnown: true },
    );
    expect(await findContacts(["ana@acme.com"])).toMatchObject([
      { name: "Ana" },
    ]);

    await upsertContacts([sender("bo@acme.com")]);
    await upsertContacts(
      [sender("Bo <bo@acme.com>"), sender("Eve <bo@acme.com>")],
      { keepKnown: true },
    );
    // The first copy fills the blank; the later one in the same call doesn't.
    expect(await findContacts(["bo@acme.com"])).toMatchObject([{ name: "Bo" }]);
  });

  it("a login and a sender never merge", async () => {
    await upsertContacts([
      fromLogin("acme/app", "ana"),
      sender("ana@acme.com"),
    ]);
    expect(await ids()).toEqual(["email:ana@acme.com", "login:acme/app:ana"]);
  });

  it("writes nothing for an empty list", async () => {
    await upsertContacts([]);
    expect(await ids()).toEqual([]);
  });
});

describe("find_contact", () => {
  const [find] = contactTools();

  beforeEach(async () => {
    await upsertContacts([
      sender("Ana Silva <ana@acme.com>"),
      sender("Bo <bo@other.example>"),
    ]);
  });

  it("find_contact finds by words", async () => {
    const answer = await find.run({ words: "silva ACME" });
    expect(answer).toContain("Ana Silva");
    expect(answer).toContain("ana@acme.com");
    expect(answer).not.toContain("bo@other.example");
  });

  it("finds by phone, and by a company that isn't the name", async () => {
    await upsertContacts([
      { ...sender("cy@cargo.example"), phone: "555 0100", company: "Cargo Co" },
    ]);
    for (const word of ["0100", "cargo co"]) {
      expect(await findContacts(word.split(" "))).toMatchObject([
        { email: "cy@cargo.example" },
      ]);
    }
  });

  it("a phone typed with brackets finds the E.164 contact", async () => {
    const vendor = fromDocument(
      "invoice",
      { ...ACME_INVOICE, vendor_phone: "+1 555 123 4567" },
      "inbox",
    ) as Contact;
    await upsertContacts([vendor]);
    for (const typed of ["(555) 123-4567", "555.123.4567", "+1 555 123 4567"]) {
      expect(await findContacts(typed.split(" "))).toMatchObject([
        { phone: "+15551234567" },
      ]);
    }
    await expect(find.run({ words: "(555) 123-4567" })).resolves.toContain(
      "+15551234567",
    );
  });

  it("says so when none match", async () => {
    await expect(find.run({ words: "nobody" })).resolves.toBe(
      'No contact matched "nobody".',
    );
  });

  it("takes % as text and gives 10 at most", async () => {
    expect(await findContacts(["%"])).toEqual([]);
    await upsertContacts(
      Array.from({ length: 12 }, (_, i) => sender(`p${i}@many.example`)),
    );
    expect(await findContacts(["many"])).toHaveLength(10);
  });
});
