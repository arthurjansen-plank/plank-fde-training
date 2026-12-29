import { afterEach, describe, expect, it, vi } from "vitest";

// A second customer from its file alone: CUSTOMER names content/customers/
// <id>.json, and every module that reads the customer loads it again.
async function underCustomer(id: string | undefined) {
  vi.resetModules();
  vi.stubEnv("CUSTOMER", id ?? "");
  const { customer, teamList } = await import("@/lib/customer");
  const { SYSTEM_PROMPT } = await import("@/lib/system-prompt");
  const { routesFor } = await import("@/lib/routing");
  const { rules } = await import("@/lib/rules");
  const { config } = await import("@/lib/config");
  return { customer, teamList, SYSTEM_PROMPT, routesFor, rules, config };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("a tenant from configuration", () => {
  it("serves Harbor Dental from content/customers/harbor-dental.json", async () => {
    const t = await underCustomer("harbor-dental");
    expect(t.config.customer).toBe("harbor-dental");
    expect(t.customer.assistant).toBe("Pearl");
    expect(t.teamList()).toBe("frontdesk, billing or clinical");
    expect(t.SYSTEM_PROMPT).toContain("Pearl");
    expect(t.SYSTEM_PROMPT).toContain("Harbor Dental");
    expect(t.SYSTEM_PROMPT).not.toContain("Fieldstone");
    // Its file puts the large model first for the chat; the rest are the defaults.
    expect(t.routesFor("chat")).toEqual(["anthropic/large", "anthropic/small"]);
    expect(t.routesFor("extract")).toEqual([
      "anthropic/small",
      "anthropic/large",
    ]);
    // The product's rules, then its own routing rules.
    expect(t.rules.map((rule) => rule.id)).toEqual([
      "contact-phone",
      "contact-company",
      "invoice-finance-lead",
      "route-billing",
      "route-clinical",
      "route-frontdesk",
    ]);
  });

  it("serves Fieldstone when CUSTOMER is unset", async () => {
    const t = await underCustomer(undefined);
    expect(t.config.customer).toBe("fieldstone");
    expect(t.customer.assistant).toBe("WorkBot");
    expect(t.routesFor("chat")[0]).toBe("anthropic/small");
  });

  it("refuses a customer with no file, naming the file", async () => {
    await expect(underCustomer("acme")).rejects.toThrow(
      "content/customers/acme.json",
    );
  });

  it("refuses a CUSTOMER that is no file name", async () => {
    await expect(underCustomer("../secrets")).rejects.toThrow(
      'CUSTOMER is "../secrets"',
    );
  });
});
