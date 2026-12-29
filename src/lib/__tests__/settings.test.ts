import { describe, expect, it } from "vitest";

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
