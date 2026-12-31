import { describe, expect, it } from "vitest";

import {
  type Access,
  allows,
  asOperator,
  currentRole,
  withRole,
} from "@/lib/roles";

const ORDER: Access[] = ["public", "viewer", "agent", "admin"];

describe("allows", () => {
  it("a role allows its own access and every weaker one", () => {
    for (const [r, role] of ORDER.entries()) {
      for (const [a, access] of ORDER.entries()) {
        expect(allows(role, access), `${role} on ${access}`).toBe(r >= a);
      }
    }
  });
});

describe("the request context", () => {
  it("no context is public", () => {
    expect(currentRole()).toBe("public");
  });

  it("holds the role across awaits, and only inside", async () => {
    const seen = await withRole("viewer", async () => {
      await new Promise((done) => setTimeout(done, 1));
      return currentRole();
    });
    expect(seen).toBe("viewer");
    expect(currentRole()).toBe("public");
  });

  it("runs an operator as admin", () => {
    expect(asOperator(currentRole)).toBe("admin");
  });
});
