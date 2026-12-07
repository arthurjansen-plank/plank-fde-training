import { beforeEach, describe, expect, it } from "vitest";
import { ZodError } from "zod";

import {
  clearRequests,
  createRequest,
  getRequest,
  listRequests,
  nextStatuses,
  parseRequestFilters,
  setRequestStatus,
  WorkRequest,
} from "@/lib/requests";

const valid = {
  title: "Renew the office lease",
  details: "Expires in March.",
  team: "operations",
  priority: "high",
};

describe("requests", () => {
  beforeEach(() => {
    clearRequests();
  });

  describe("createRequest", () => {
    it("returns a stored request that matches the WorkRequest schema", () => {
      const request = createRequest(valid);
      expect(WorkRequest.parse(request)).toEqual(request);
      expect(request).toMatchObject(valid);
    });

    it("trims the title and the details", () => {
      const request = createRequest({
        ...valid,
        title: "  Renew the office lease  ",
        details: "\n Expires in March. \t",
      });
      expect(request.title).toBe("Renew the office lease");
      expect(request.details).toBe("Expires in March.");
    });

    it("fills defaults: empty details, medium priority, open status, an id and a date", () => {
      const request = createRequest({
        title: "Order laptops",
        team: "finance",
      });
      expect(request.details).toBe("");
      expect(request.priority).toBe("medium");
      expect(request.status).toBe("open");
      expect(request.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(Number.isNaN(Date.parse(request.createdAt))).toBe(false);
    });

    it("rejects a title that is too short once trimmed", () => {
      expect(() => createRequest({ ...valid, title: "  ab  " })).toThrow(
        ZodError,
      );
    });

    it("rejects an unknown team or priority", () => {
      expect(() => createRequest({ ...valid, team: "legal" })).toThrow(
        ZodError,
      );
      expect(() => createRequest({ ...valid, priority: "urgent" })).toThrow(
        ZodError,
      );
    });

    it("rejects input that is not an object, and stores nothing", async () => {
      expect(() => createRequest(null)).toThrow(ZodError);
      expect(await listRequests()).toEqual([]);
    });
  });

  describe("listRequests", () => {
    it("is empty at first", async () => {
      expect(await listRequests()).toEqual([]);
    });

    it("returns requests newest first", async () => {
      const first = createRequest({ ...valid, title: "First request" });
      const second = createRequest({ ...valid, title: "Second request" });
      const list = await listRequests();
      expect(list.map((r) => r.id)).toEqual([second.id, first.id]);
    });

    it("returns a copy, so callers can't change the stored list", async () => {
      createRequest(valid);
      const list = await listRequests();
      list.pop();
      expect(await listRequests()).toHaveLength(1);
    });

    it("keeps only the requests of the team and status asked for", async () => {
      const ops = createRequest({ ...valid, team: "operations" });
      const finance = createRequest({ ...valid, team: "finance" });
      // There is no way to change a status yet, so set it on the stored object.
      finance.status = "done";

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
  });

  describe("parseRequestFilters", () => {
    it("reads a known team and status", () => {
      expect(
        parseRequestFilters({ team: "finance", status: "in_progress" }),
      ).toEqual({ team: "finance", status: "in_progress" });
    });

    it("ignores unknown values and unknown keys", () => {
      expect(
        parseRequestFilters({ team: "legal", status: "lost", page: "2" }),
      ).toEqual({ team: undefined, status: undefined });
    });

    it("uses the first value of a repeated key", () => {
      expect(parseRequestFilters({ team: ["support", "finance"] })).toEqual({
        team: "support",
        status: undefined,
      });
    });

    it("gives no filters for input that is not an object", () => {
      expect(parseRequestFilters(null)).toEqual({});
      expect(parseRequestFilters("team=finance")).toEqual({});
    });
  });

  describe("getRequest", () => {
    it("finds a stored request by its id", async () => {
      createRequest({ ...valid, title: "Another one" });
      const request = createRequest(valid);
      expect(await getRequest(request.id)).toEqual(request);
    });

    it("returns undefined for an unknown id", async () => {
      createRequest(valid);
      expect(
        await getRequest("00000000-0000-4000-8000-000000000999"),
      ).toBeUndefined();
    });
  });

  describe("nextStatuses", () => {
    it("lists every status but the current one", () => {
      expect(nextStatuses("open")).toEqual(["in_progress", "done"]);
      expect(nextStatuses("in_progress")).toEqual(["open", "done"]);
      expect(nextStatuses("done")).toEqual(["open", "in_progress"]);
    });
  });

  describe("setRequestStatus", () => {
    it("moves the request to the new status", async () => {
      const request = createRequest(valid);
      expect(setRequestStatus(request.id, "done")?.status).toBe("done");
      expect((await getRequest(request.id))?.status).toBe("done");
    });

    it("returns undefined for an unknown id, and changes nothing", async () => {
      const request = createRequest(valid);
      expect(
        setRequestStatus("00000000-0000-4000-8000-000000000000", "done"),
      ).toBeUndefined();
      expect((await getRequest(request.id))?.status).toBe("open");
    });
  });
});
