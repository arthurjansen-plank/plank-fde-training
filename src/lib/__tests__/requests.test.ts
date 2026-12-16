import { beforeEach, describe, expect, it } from "vitest";
import { ZodError } from "zod";

import { query } from "@/lib/db";
import { WorkRequest } from "@/lib/request-model";
import {
  clearRequests,
  createRequest,
  getRequest,
  listRequests,
  requestSummary,
  SUMMARY_LATEST,
  updateRequest,
} from "@/lib/requests";

// These run real SQL on an in-memory Postgres (PGlite, DATABASE_URL=memory://
// in vitest.config.mts), so they test the queries, not a stand-in.

const valid = {
  title: "Renew the office lease",
  details: "Expires in March.",
  team: "operations",
  priority: "high",
};

const UNKNOWN_ID = "00000000-0000-4000-8000-000000000999";

describe("requests", () => {
  beforeEach(async () => {
    await clearRequests();
  });

  describe("createRequest", () => {
    it("returns a stored request that matches the WorkRequest schema", async () => {
      const request = await createRequest(valid);
      expect(WorkRequest.parse(request)).toEqual(request);
      expect(request).toMatchObject(valid);
    });

    it("given an id it already has, returns that request unchanged", async () => {
      const id = crypto.randomUUID();
      const first = await createRequest(valid, id);
      const again = await createRequest(
        { ...valid, title: "Something else" },
        id,
      );
      expect(again).toEqual(first);
      expect(await listRequests()).toHaveLength(1);
    });

    it("trims the title and the details", async () => {
      const request = await createRequest({
        ...valid,
        title: "  Renew the office lease  ",
        details: "\n Expires in March. \t",
      });
      expect(request.title).toBe("Renew the office lease");
      expect(request.details).toBe("Expires in March.");
    });

    it("fills defaults: empty details, medium priority, open status, an id and a date", async () => {
      const request = await createRequest({
        title: "Order laptops",
        team: "finance",
      });
      expect(request.details).toBe("");
      expect(request.priority).toBe("medium");
      expect(request.status).toBe("open");
      expect(request.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(Number.isNaN(Date.parse(request.createdAt))).toBe(false);
    });

    it("rejects a title that is too short once trimmed", async () => {
      await expect(
        createRequest({ ...valid, title: "  ab  " }),
      ).rejects.toThrow(ZodError);
    });

    it("rejects an unknown team or priority", async () => {
      await expect(createRequest({ ...valid, team: "legal" })).rejects.toThrow(
        ZodError,
      );
      await expect(
        createRequest({ ...valid, priority: "urgent" }),
      ).rejects.toThrow(ZodError);
    });

    it("rejects input that is not an object, and stores nothing", async () => {
      await expect(createRequest(null)).rejects.toThrow(ZodError);
      expect(await listRequests()).toEqual([]);
    });

    it("stores SQL in a title as plain text", async () => {
      const title = "Fix it'); DROP TABLE requests; --";
      const request = await createRequest({ ...valid, title });
      expect((await getRequest(request.id))?.title).toBe(title);
      expect(await listRequests()).toHaveLength(1);
    });
  });

  describe("listRequests", () => {
    it("is empty at first", async () => {
      expect(await listRequests()).toEqual([]);
    });

    it("returns requests newest first, even within the same millisecond", async () => {
      const ids: string[] = [];
      for (let i = 0; i < 20; i++) {
        ids.push((await createRequest({ ...valid, title: `Request ${i}` })).id);
      }
      expect((await listRequests()).map((r) => r.id)).toEqual(ids.reverse());
    });

    it("keeps only the requests of the team and status asked for", async () => {
      const ops = await createRequest({ ...valid, team: "operations" });
      const finance = await createRequest({ ...valid, team: "finance" });
      await updateRequest(finance.id, { status: "done" });

      expect(
        (await listRequests({ team: "operations" })).map((r) => r.id),
      ).toEqual([ops.id]);
      expect((await listRequests({ status: "done" })).map((r) => r.id)).toEqual(
        [finance.id],
      );
      expect(
        await listRequests({ team: "operations", status: "done" }),
      ).toEqual([]);
    });

    it("fails loudly on a row the schema rejects, instead of showing it", async () => {
      await query(
        `INSERT INTO requests (id, title, team, priority, status, created_at)
         VALUES ($1, 'Bad row', 'legal', 'high', 'open', now())`,
        [crypto.randomUUID()],
      );
      await expect(listRequests()).rejects.toThrow(ZodError);
    });
  });

  describe("getRequest", () => {
    it("finds a stored request by its id", async () => {
      await createRequest({ ...valid, title: "Another one" });
      const request = await createRequest(valid);
      expect(await getRequest(request.id)).toEqual(request);
    });

    it("returns undefined for an unknown id", async () => {
      await createRequest(valid);
      expect(await getRequest(UNKNOWN_ID)).toBeUndefined();
    });

    it("returns undefined for an id that is not a uuid, without a database error", async () => {
      expect(await getRequest("not-a-uuid")).toBeUndefined();
      expect(await getRequest("1 OR 1=1")).toBeUndefined();
    });
  });

  describe("updateRequest", () => {
    it("moves the request to the new status", async () => {
      const request = await createRequest(valid);
      expect(
        (await updateRequest(request.id, { status: "done" }))?.status,
      ).toBe("done");
      expect((await getRequest(request.id))?.status).toBe("done");
    });

    it("changes nothing else", async () => {
      const request = await createRequest(valid);
      const updated = await updateRequest(request.id, {
        status: "in_progress",
      });
      expect(updated).toEqual({ ...request, status: "in_progress" });
    });

    it("keeps the status when no change is given", async () => {
      const request = await createRequest(valid);
      expect(await updateRequest(request.id, {})).toEqual(request);
    });

    it("returns undefined for an unknown id, and changes nothing", async () => {
      const request = await createRequest(valid);
      expect(
        await updateRequest(UNKNOWN_ID, { status: "done" }),
      ).toBeUndefined();
      expect(await updateRequest("nope", { status: "done" })).toBeUndefined();
      expect((await getRequest(request.id))?.status).toBe("open");
    });

    it("edits the fields someone fills in, trimmed, and keeps the rest", async () => {
      const request = await createRequest(valid);
      const updated = await updateRequest(request.id, {
        title: "  Renew the lease for 2 years  ",
        team: "finance",
      });
      expect(updated).toEqual({
        ...request,
        title: "Renew the lease for 2 years",
        team: "finance",
      });
      expect(await getRequest(request.id)).toEqual(updated);
    });

    it("can clear the details, which is not the same as leaving them out", async () => {
      const request = await createRequest(valid);
      expect((await updateRequest(request.id, { details: "" }))?.details).toBe(
        "",
      );
      const again = await updateRequest(request.id, { priority: "low" });
      expect(again).toMatchObject({ details: "", priority: "low" });
    });

    it("never changes the id or the creation time", async () => {
      const request = await createRequest(valid);
      const updated = await updateRequest(request.id, {
        id: "00000000-0000-4000-8000-000000000000",
        createdAt: "1999-01-01T00:00:00.000Z",
        title: "Still the same request",
      } as never);
      expect(updated?.id).toBe(request.id);
      expect(updated?.createdAt).toBe(request.createdAt);
    });

    it("rejects an edit that breaks the filing rules, and changes nothing", async () => {
      const request = await createRequest(valid);
      await expect(
        updateRequest(request.id, { title: "  ab  " }),
      ).rejects.toThrow(ZodError);
      await expect(
        updateRequest(request.id, { team: "legal" } as never),
      ).rejects.toThrow(ZodError);
      expect(await getRequest(request.id)).toEqual(request);
    });

    it("rejects an unknown status", async () => {
      const request = await createRequest(valid);
      await expect(
        updateRequest(request.id, { status: "lost" } as never),
      ).rejects.toThrow(ZodError);
    });
  });

  describe("requestSummary", () => {
    it("is all zeros with no requests", async () => {
      expect(await requestSummary()).toEqual({
        total: 0,
        byStatus: { open: 0, in_progress: 0, done: 0 },
        byTeam: { operations: 0, finance: 0, support: 0 },
        byPriority: { low: 0, medium: 0, high: 0 },
        latest: [],
      });
    });

    it("counts requests by status, team and priority", async () => {
      await createRequest({ ...valid, team: "operations", priority: "high" });
      await createRequest({ ...valid, team: "operations", priority: "low" });
      const done = await createRequest({ ...valid, team: "finance" });
      await updateRequest(done.id, { status: "done" });

      const summary = await requestSummary();
      expect(summary.total).toBe(3);
      expect(summary.byStatus).toEqual({ open: 2, in_progress: 0, done: 1 });
      expect(summary.byTeam).toEqual({ operations: 2, finance: 1, support: 0 });
      expect(summary.byPriority).toEqual({ low: 1, medium: 0, high: 2 });
    });

    it(`lists the ${SUMMARY_LATEST} latest requests, newest first`, async () => {
      for (let i = 1; i <= SUMMARY_LATEST + 2; i++) {
        await createRequest({ ...valid, title: `Request number ${i}` });
      }
      const { total, latest } = await requestSummary();
      expect(total).toBe(SUMMARY_LATEST + 2);
      expect(latest).toHaveLength(SUMMARY_LATEST);
      expect(latest[0].title).toBe(`Request number ${SUMMARY_LATEST + 2}`);
    });
  });
});
