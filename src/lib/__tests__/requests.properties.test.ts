import { beforeEach, describe, expect, it } from "vitest";

import { countByStatus } from "@/app/admin/overview";
import { TEAMS } from "@/lib/customer";
import {
  nextStatuses,
  PRIORITIES,
  STATUSES,
  WorkRequest,
} from "@/lib/request-model";
import {
  NewRequest,
  clearRequests,
  createRequest,
  getRequest,
  listRequests,
  updateRequest,
} from "@/lib/requests";
import { random, type Random } from "@/test/random";

// Property tests: instead of a few hand-picked examples, thousands of seeded
// random inputs, each checked against a rule that must always hold.

// A value of any type a careless client might send for a field.
function anything(r: Random, good: readonly string[]): unknown {
  switch (r.int(0, 6)) {
    case 0:
      return r.pick(good);
    case 1:
      return ` ${r.pick(good)} `; // valid word with spaces: still invalid
    case 2:
      return r.pick(good).toUpperCase();
    case 3:
      return undefined;
    case 4:
      return r.pick([null, 0, 1, true, [], {}, ["finance"]]);
    default:
      return r.text(8);
  }
}

// The rules for a new request, written independently of the Zod schema.
// If the two disagree on any input, one of them is wrong.
function referenceAccepts(input: Record<string, unknown>): boolean {
  const { title, details, team, priority } = input;
  if (typeof title !== "string") return false;
  const t = title.trim().length;
  if (t < 3 || t > 120) return false;
  if (details !== undefined) {
    if (typeof details !== "string" || details.trim().length > 2000)
      return false;
  }
  if (!(TEAMS as readonly unknown[]).includes(team)) return false;
  if (
    priority !== undefined &&
    !(PRIORITIES as readonly unknown[]).includes(priority)
  )
    return false;
  return true;
}

function randomInput(r: Random): Record<string, unknown> {
  const input: Record<string, unknown> = {};
  // Titles cluster around the 3 and 120 limits, where off-by-one bugs live.
  const titleLength = r.pick([0, 1, 2, 3, 4, 119, 120, 121, r.int(0, 140)]);
  const pad = r.pick(["", " ", " ", "\n\t", "﻿ "]);
  if (r.int(0, 9) > 0) {
    input.title =
      pad + "x".repeat(titleLength) + pad + (r.bool() ? "" : r.text(3));
  } else {
    input.title = r.pick([null, 42, ["a title"], { title: "nested" }]);
  }
  if (r.bool()) {
    input.details = r.bool()
      ? r.text(30)
      : " ".repeat(r.int(0, 5)) + "d".repeat(r.pick([1999, 2000, 2001]));
  }
  input.team = anything(r, TEAMS);
  if (r.bool()) input.priority = anything(r, PRIORITIES);
  // Fields a client must never be able to set.
  if (r.bool()) input.status = "done";
  if (r.bool()) input.id = "00000000-0000-4000-8000-000000000000";
  return input;
}

describe("NewRequest, against a reference model", () => {
  it("accepts exactly the inputs the written rules accept (2000 cases)", () => {
    const r = random(20261207);
    for (let i = 0; i < 2000; i++) {
      const input = randomInput(r);
      const accepted = NewRequest.safeParse(input).success;
      expect(
        accepted,
        `case ${i}: ${JSON.stringify(input).slice(0, 200)}`,
      ).toBe(referenceAccepts(input));
    }
  });

  it("is idempotent: parsing its own output changes nothing", () => {
    const r = random(7);
    for (let i = 0; i < 500; i++) {
      const parsed = NewRequest.safeParse(randomInput(r));
      if (!parsed.success) continue;
      expect(NewRequest.parse(parsed.data)).toEqual(parsed.data);
    }
  });

  it("never lets a client choose the status, id or creation time", async () => {
    const r = random(99);
    await clearRequests();
    for (let i = 0; i < 300; i++) {
      const input = {
        ...randomInput(r),
        title: "Valid title",
        team: "finance",
        status: "done",
        id: "00000000-0000-4000-8000-000000000000",
        createdAt: "1999-01-01T00:00:00.000Z",
      };
      if (!NewRequest.safeParse(input).success) continue;
      const stored = await createRequest(input);
      expect(stored.status).toBe("open");
      expect(stored.id).not.toBe(input.id);
      expect(stored.createdAt).not.toBe(input.createdAt);
      expect(WorkRequest.parse(stored)).toEqual(stored);
    }
  });
});

describe("the requests list, as a set", () => {
  beforeEach(async () => {
    await clearRequests();
  });

  // Fills the store with requests in random teams and statuses.
  async function populate(r: Random, count: number) {
    for (let i = 0; i < count; i++) {
      const request = await createRequest({
        title: `Request ${i}`,
        team: r.pick(TEAMS),
        priority: r.pick(PRIORITIES),
      });
      await updateRequest(request.id, { status: r.pick(STATUSES) });
    }
  }

  it("filters partition it: every request is in exactly one team × status cell", async () => {
    await populate(random(3), 120);
    const all = await listRequests();

    const seen = new Map<string, number>();
    for (const team of TEAMS) {
      for (const status of STATUSES) {
        for (const request of await listRequests({ team, status })) {
          expect(request.team).toBe(team);
          expect(request.status).toBe(status);
          seen.set(request.id, (seen.get(request.id) ?? 0) + 1);
        }
      }
    }
    expect(seen.size).toBe(all.length);
    expect([...seen.values()].every((times) => times === 1)).toBe(true);
  });

  it("a filtered list keeps the newest-first order of the full list", async () => {
    await populate(random(11), 60);
    const order = (await listRequests()).map((request) => request.id);
    for (const team of [undefined, ...TEAMS]) {
      for (const status of [undefined, ...STATUSES]) {
        const ids = (await listRequests({ team, status })).map((x) => x.id);
        const positions = ids.map((id) => order.indexOf(id));
        expect(positions).toEqual([...positions].sort((a, b) => a - b));
      }
    }
  });

  it("the admin counts match the filtered lists through 500 random status changes", async () => {
    const r = random(5);
    await populate(r, 40);
    const ids = (await listRequests()).map((request) => request.id);

    for (let step = 0; step < 500; step++) {
      const id = r.pick(ids);
      const current = (await listRequests()).find((x) => x.id === id)!;
      // Only moves the buttons offer: never to the status it already has.
      const target = r.pick(nextStatuses(current.status));
      expect(target).not.toBe(current.status);
      await updateRequest(id, { status: target });

      const all = await listRequests();
      const counts = countByStatus(all);
      expect(counts.reduce((sum, c) => sum + c.count, 0)).toBe(ids.length);
      for (const { status, count } of counts) {
        expect(count).toBe((await listRequests({ status })).length);
      }
    }
  });

  it("hands out copies: editing what a read returns changes nothing stored", async () => {
    const { id } = await createRequest({
      title: "Order laptops",
      team: "finance",
    });
    // Each read parses fresh rows, so a page that edits its data in place
    // can't edit what is stored.
    (await listRequests())[0].status = "done";
    (await getRequest(id))!.title = "Changed";
    const stored = (await getRequest(id))!;
    expect(stored.status).toBe("open");
    expect(stored.title).toBe("Order laptops");
  });

  it("from any status, every other status is one click away", () => {
    for (const from of STATUSES) {
      expect(new Set([from, ...nextStatuses(from)])).toEqual(new Set(STATUSES));
    }
  });
});
