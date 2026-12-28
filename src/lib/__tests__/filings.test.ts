import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

import { query } from "@/lib/db";
import { once, type Filed } from "@/lib/filings";

const filed = { number: 7, link: "https://github.com/acme/app/issues/7" };

let write: Mock<() => Promise<Filed>>;
let find: Mock<() => Promise<Filed | undefined>>;

beforeEach(async () => {
  await query("DELETE FROM filings");
  write = vi.fn<() => Promise<Filed>>(async () => filed);
  find = vi.fn<() => Promise<Filed | undefined>>(async () => undefined);
});

describe("once", () => {
  it("the same key returns the first result", async () => {
    expect(await once("issue", "k1", write, find)).toEqual({
      status: "made",
      ...filed,
    });
    expect(await once("issue", "k1", write, find)).toEqual({
      status: "repeat",
      ...filed,
    });
    expect(write).toHaveBeenCalledTimes(1);
  });

  it("2 calls at once make one write", async () => {
    const results = await Promise.all([
      once("issue", "k2", write, find),
      once("issue", "k2", write, find),
    ]);
    expect(write).toHaveBeenCalledTimes(1);
    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === "made")).toHaveLength(1);
  });

  it("a failed write frees its key", async () => {
    write.mockRejectedValueOnce(new Error("boom"));
    await expect(once("issue", "k3", write, find)).rejects.toThrow("boom");
    expect(await once("issue", "k3", write, find)).toMatchObject({
      status: "made",
    });
    expect(write).toHaveBeenCalledTimes(2);
  });

  it("a write in flight", async () => {
    await query(
      "INSERT INTO filings (kind, key, number, link, claimed_at) VALUES ('issue', 'k4', NULL, NULL, now())",
    );
    expect(await once("issue", "k4", write, find)).toEqual({
      status: "in_flight",
    });
    expect(write).not.toHaveBeenCalled();
  });

  it("a stale claim is found, not made again", async () => {
    await query(
      "INSERT INTO filings (kind, key, number, link, claimed_at) VALUES ('issue', 'k5', NULL, NULL, now() - interval '6 minutes')",
    );
    find.mockResolvedValueOnce(filed);
    expect(await once("issue", "k5", write, find)).toEqual({
      status: "made",
      ...filed,
    });
    expect(write).not.toHaveBeenCalled();
    expect(await once("issue", "k5", write, find)).toMatchObject({
      status: "repeat",
    });
  });

  it("a stale claim with nothing found is written", async () => {
    await query(
      "INSERT INTO filings (kind, key, number, link, claimed_at) VALUES ('issue', 'k6', NULL, NULL, now() - interval '6 minutes')",
    );
    expect(await once("issue", "k6", write, find)).toMatchObject({
      status: "made",
    });
    expect(write).toHaveBeenCalledTimes(1);
  });

  it("a lost response is found", async () => {
    write.mockRejectedValueOnce(new Error("timeout"));
    find.mockResolvedValueOnce(filed);
    expect(await once("issue", "k7", write, find)).toEqual({
      status: "made",
      ...filed,
    });
    expect(write).toHaveBeenCalledTimes(1);
    expect(await once("issue", "k7", write, find)).toMatchObject({
      status: "repeat",
    });
  });

  it("a comment under a key the filing used", async () => {
    await once("issue", "k8", write, find);
    await once("comment", "k8", write, find);
    expect(write).toHaveBeenCalledTimes(2);
  });
});
