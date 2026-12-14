import { beforeEach, describe, expect, it } from "vitest";

import {
  intake,
  toNewRequest,
  triage,
  Triage,
  type Triage as TriageResult,
} from "@/lib/intake";
import { clearRequests, listRequests } from "@/lib/requests";
import { mockObjectModel } from "@/test/mock-model";

// Intake against a scripted model: the "model" returns a fixed triage, so the
// tests check the workflow around it (the prompt, the schema, the request).

const MESSAGE = `Hi team,

The label printer in warehouse B jams on every print since this morning, so we
can't print shipping labels and orders are piling up.

Thanks,
Dana`;

const TRIAGED: TriageResult = {
  title: "Label printer in warehouse B jams on every print",
  body: "The label printer in warehouse B jams on every print since this morning, so we can't print shipping labels and orders are piling up.",
  team: "operations",
  priority: "high",
};

const noCost = () => {};

describe("triage", () => {
  it("sends the message to the model and returns its triage", async () => {
    const model = mockObjectModel(TRIAGED);
    expect(await triage(MESSAGE, model, { onCost: noCost })).toEqual(TRIAGED);
    const call = model.doGenerateCalls[0];
    expect(JSON.stringify(call.prompt)).toContain("warehouse B jams");
    // The field descriptions carry the business rules, as a JSON schema.
    expect(call.responseFormat).toMatchObject({ type: "json" });
    expect(JSON.stringify(call.responseFormat)).toContain(
      "everything else, the default",
    );
  });

  it("states the rules for each field in its description", () => {
    const shape = Triage.shape;
    expect(shape.team.description).toMatch(/finance: money/);
    expect(shape.priority.description).toMatch(
      /high: work or a customer is blocked/,
    );
    expect(shape.body.description).toMatch(/sender's own words/);
    // The title's limit is the one toNewRequest enforces.
    expect(shape.title.description).toMatch(/At most 120 characters/);
  });

  it("refuses a triage outside the schema", async () => {
    const model = mockObjectModel({ ...TRIAGED, team: "people" });
    await expect(triage(MESSAGE, model, { onCost: noCost })).rejects.toThrow();
  });
});

describe("intake", () => {
  beforeEach(async () => {
    await clearRequests();
  });

  it("files the triaged message as a request", async () => {
    const request = await intake(MESSAGE, mockObjectModel(TRIAGED), {
      onCost: noCost,
    });
    expect(request).toMatchObject({
      title: TRIAGED.title,
      details: TRIAGED.body,
      team: "operations",
      priority: "high",
      status: "open",
    });
    expect((await listRequests()).map((r) => r.id)).toEqual([request.id]);
  });

  it("cuts a title or body the model made too long, instead of losing the message", () => {
    const request = toNewRequest({
      ...TRIAGED,
      title: "x".repeat(300),
      body: "y".repeat(5_000),
    });
    expect(request.title).toHaveLength(120);
    expect(request.title.endsWith("…")).toBe(true);
    expect(request.details).toHaveLength(2_000);
    // A title within the limit is kept as it is.
    const fits = "z".repeat(120);
    expect(toNewRequest({ ...TRIAGED, title: fits }).title).toBe(fits);
  });

  it("refuses a title too short for a request, and files nothing", async () => {
    await expect(
      intake(MESSAGE, mockObjectModel({ ...TRIAGED, title: "x" }), {
        onCost: noCost,
      }),
    ).rejects.toThrow(/at least 3 characters/);
    expect(await listRequests()).toEqual([]);
  });
});
