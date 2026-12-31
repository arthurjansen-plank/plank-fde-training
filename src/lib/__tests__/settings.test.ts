import { afterEach, describe, expect, it, vi } from "vitest";

import raw from "../../../content/customers/fieldstone.json";
import { Customer } from "@/lib/customer";
import {
  defaults,
  Overrides,
  resolve,
  ROUTE_NAMES,
  Settings,
  TASKS,
} from "@/lib/settings";

describe("resolve", () => {
  it("keeps the defaults without overrides", () => {
    expect(resolve(defaults, undefined, undefined)).toEqual(defaults);
    expect(resolve(defaults, {}, "")).toEqual(defaults);
    expect(Object.keys(defaults.routes).sort()).toEqual([...TASKS].sort());
    expect(defaults.pageMaxAgeMinutes).toBe(60);
  });

  it("takes the customer's routes for a task and the defaults for the rest", () => {
    const settings = resolve(
      defaults,
      { routes: { chat: ["openai/small"] } },
      undefined,
    );
    expect(settings.routes).toEqual({
      ...defaults.routes,
      chat: ["openai/small"],
    });
    expect(settings.pageMaxAgeMinutes).toBe(defaults.pageMaxAgeMinutes);
  });

  it("puts a ROUTES pair first, after the customer's list", () => {
    const overrides = {
      routes: { chat: ["openai/small" as const, "anthropic/large" as const] },
    };
    const settings = resolve(
      defaults,
      overrides,
      "chat=anthropic/large,triage=openai/large",
    );
    expect(settings.routes.chat).toEqual(["anthropic/large", "openai/small"]);
    expect(settings.routes.triage).toEqual([
      "openai/large",
      ...defaults.routes.triage,
    ]);
    expect(settings.routes.extract).toEqual(defaults.routes.extract);
  });

  it("lets a customer change the page age alone", () => {
    expect(resolve(defaults, { pageMaxAgeMinutes: 5 }, undefined)).toEqual({
      ...defaults,
      pageMaxAgeMinutes: 5,
    });
  });

  it("takes a customer's shorter retention windows, one at a time", () => {
    expect(defaults.retention).toEqual({
      tracesDays: 90,
      measurementsDays: 30,
      documentBytesDays: 30,
    });
    const overrides = Overrides.parse({ retention: { tracesDays: 7 } });
    expect(resolve(defaults, overrides, undefined).retention).toEqual({
      ...defaults.retention,
      tracesDays: 7,
    });
  });

  it("refuses an unknown task or route in the overrides, naming the path", () => {
    const paths = (value: unknown) =>
      Overrides.safeParse(value).error?.issues.map((issue) =>
        [
          ...issue.path,
          ...(issue.code === "unrecognized_keys" ? issue.keys : []),
        ].join("."),
      );
    expect(paths({ routes: { chat: ["anthropic/medium"] } })).toEqual([
      "routes.chat.0",
    ]);
    expect(paths({ routes: { titles: ["anthropic/small"] } })).toEqual([
      "routes.titles",
    ]);
    expect(paths({ pageAge: 1 })).toEqual(["pageAge"]);
    expect(paths({ routes: { chat: [] } })).toEqual(["routes.chat"]);
    expect(
      paths({ routes: { chat: ["openai/small", "openai/small"] } }),
    ).toEqual(["routes.chat"]);
    expect(paths({ pageMaxAgeMinutes: 0 })).toEqual(["pageMaxAgeMinutes"]);
    expect(Settings.safeParse({ ...defaults, routes: {} }).success).toBe(false);
  });

  it("refuses a bad ROUTES pair", () => {
    for (const bad of [
      "chat=anthropic/medium",
      "titles=anthropic/small",
      "chat",
      "chat=",
    ]) {
      expect(() => resolve(defaults, undefined, bad), bad).toThrow(
        new RegExp(
          `ROUTES.*${TASKS.join(", ")}.*${ROUTE_NAMES.join(", ")}`.replaceAll(
            "/",
            "\\/",
          ),
        ),
      );
    }
  });
});

describe("the customer's settings", () => {
  it("refuses a bad route in the customer's file, naming the path", () => {
    const result = Customer.safeParse({
      ...raw,
      settings: { routes: { chat: ["anthropic/medium"] } },
    });
    expect(result.error?.issues.map((issue) => issue.path.join("."))).toEqual([
      "settings.routes.chat.0",
    ]);
  });
});

describe("the customer's retention", () => {
  it.each([
    ["tracesDays", 91],
    ["measurementsDays", 31],
    ["documentBytesDays", 31],
    ["tracesDays", 0],
    ["tracesDays", 1.5],
  ])("refuses %s of %s, naming the field", (field, days) => {
    const result = Customer.safeParse({
      ...raw,
      settings: { retention: { [field]: days } },
    });
    expect(result.error?.issues.map((issue) => issue.path.join("."))).toEqual([
      `settings.retention.${field}`,
    ]);
  });
});

describe("config.settings", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.doUnmock("@/lib/customer");
    vi.resetModules();
  });

  // The next imports load the configuration again, with these.
  function load(routesEnv: string, settings?: Overrides) {
    vi.resetModules();
    vi.stubEnv("ROUTES", routesEnv);
    vi.doMock("@/lib/customer", async (importOriginal) => {
      const actual = await importOriginal<typeof import("@/lib/customer")>();
      return { ...actual, customer: { ...actual.customer, settings } };
    });
  }

  it("throws on a bad ROUTES pair when the configuration loads", async () => {
    load("chat=anthropic/medium");
    await expect(import("@/lib/config")).rejects.toThrow(
      /ROUTES has "chat=anthropic\/medium"/,
    );
  });

  it("gives routesFor the customer's routes and then ROUTES", async () => {
    load("triage=openai/large", { routes: { chat: ["openai/small"] } });
    const { routesFor } = await import("@/lib/routing");
    expect(routesFor("chat")).toEqual(["openai/small"]);
    expect(routesFor("triage")).toEqual([
      "openai/large",
      ...defaults.routes.triage,
    ]);
  });

  it("has read_url keep a page for the customer's pageMaxAgeMinutes", async () => {
    load("", { pageMaxAgeMinutes: 5 });
    const { readUrlTool } = await import("@/lib/tools");
    let time = Date.parse("2026-03-01T12:00:00Z");
    let fetches = 0;
    const read = readUrlTool({
      now: () => time,
      fetch: async () => {
        fetches += 1;
        return new Response("Hours.", {
          headers: { "content-type": "text/plain" },
        });
      },
      lookup: async () => ["93.184.216.34"],
    });
    const url = "https://example.com/settings-age";
    await read.run({ url });

    time += 5 * 60 * 1000;
    await read.run({ url });
    expect(fetches).toBe(1);

    // A millisecond older: the saved copy is served and a new one fetched.
    time += 1;
    await read.run({ url });
    await vi.waitFor(() => expect(fetches).toBe(2));
  });
});
