import { beforeEach, describe, expect, it, vi } from "vitest";

const config = vi.hoisted(() => ({
  isProduction: true,
  adminPassword: "correct horse battery" as string | undefined,
}));
vi.mock("@/lib/config", () => ({ config }));
const address = vi.hoisted(() => ({ current: "1.1.1.1" }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": address.current }),
}));

// The tries live in the module, so each test loads it fresh.
let refuseAdmin: typeof import("@/lib/admin").refuseAdmin;
beforeEach(async () => {
  vi.resetModules();
  ({ refuseAdmin } = await import("@/lib/admin"));
  Object.assign(config, {
    isProduction: true,
    adminPassword: "correct horse battery",
  });
});

describe("refuseAdmin", () => {
  it("asks for nothing outside production", async () => {
    config.isProduction = false;
    expect(await refuseAdmin("")).toBeUndefined();
  });

  it("refuses every change in production without a password, or with a short one", async () => {
    for (const set of [undefined, "", "15-characters-x"]) {
      config.adminPassword = set;
      for (const guess of ["", "undefined", "15-characters-x"]) {
        expect(await refuseAdmin(guess)).toMatch(/Changes are off here/);
      }
    }
  });

  it("takes only the exact password", async () => {
    expect(await refuseAdmin("correct horse battery")).toBeUndefined();
    for (const guess of [
      "",
      "correct",
      "correct horse battery ",
      "CORRECT HORSE BATTERY",
    ]) {
      expect(await refuseAdmin(guess)).toBe("That isn't the admin password.");
    }
  });

  it("stops one address after 10 tries, even with the right password, and not another", async () => {
    const tries = await Promise.all(
      Array.from({ length: 10 }, () => refuseAdmin("guess")),
    );
    expect(new Set(tries)).toEqual(new Set(["That isn't the admin password."]));
    expect(await refuseAdmin("correct horse battery")).toMatch(
      /Too many tries/,
    );
    address.current = "2.2.2.2";
    expect(await refuseAdmin("correct horse battery")).toBeUndefined();
  });
});
