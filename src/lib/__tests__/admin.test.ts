import { beforeEach, describe, expect, it, vi } from "vitest";

const config = vi.hoisted(() => ({
  isProduction: true,
  adminPassword: "correct horse" as string | undefined,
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
  Object.assign(config, { isProduction: true, adminPassword: "correct horse" });
});

describe("refuseAdmin", () => {
  it("asks for nothing outside production", async () => {
    config.isProduction = false;
    expect(await refuseAdmin("")).toBeUndefined();
  });

  it("refuses every change in production without a password set", async () => {
    config.adminPassword = undefined;
    for (const guess of ["", "undefined"]) {
      expect(await refuseAdmin(guess)).toMatch(/ADMIN_PASSWORD isn't set/);
    }
  });

  it("takes only the exact password", async () => {
    expect(await refuseAdmin("correct horse")).toBeUndefined();
    for (const guess of ["", "correct", "correct horse ", "CORRECT HORSE"]) {
      expect(await refuseAdmin(guess)).toBe("That isn't the admin password.");
    }
  });

  it("stops one address after 10 tries, even with the right password, and not another", async () => {
    const tries = await Promise.all(
      Array.from({ length: 10 }, () => refuseAdmin("guess")),
    );
    expect(new Set(tries)).toEqual(new Set(["That isn't the admin password."]));
    expect(await refuseAdmin("correct horse")).toMatch(/Too many tries/);
    address.current = "2.2.2.2";
    expect(await refuseAdmin("correct horse")).toBeUndefined();
  });
});
