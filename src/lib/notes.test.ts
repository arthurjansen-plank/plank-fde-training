import { beforeEach, describe, expect, it } from "vitest";

import { clearNotes, listNotes, saveNote } from "@/lib/notes";

// Real SQL on an in-memory Postgres (DATABASE_URL=memory://).

describe("notes", () => {
  beforeEach(async () => {
    await clearNotes();
  });

  it("saves a note and reads it back, newest first", async () => {
    const first = await saveNote("Laptop request is urgent.");
    const second = await saveNote("Travel to Lisbon on the 14th.");

    expect(first.text).toBe("Laptop request is urgent.");
    expect(await listNotes()).toEqual([second, first]);
  });

  it("keeps the text as typed, quotes included", async () => {
    const text = `It's "fine"; DROP TABLE notes; --`;
    await saveNote(text);
    expect((await listNotes())[0].text).toBe(text);
  });
});
