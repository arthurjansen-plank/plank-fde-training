import { describe, expect, it } from "vitest";

import { priceOf } from "@/lib/providers";
import {
  aiModel,
  idOf,
  ROUTE_NAMES,
  modelOf,
  parseRoutes,
  routes,
  routesFor,
  TASKS,
} from "@/lib/routing";

describe("the routing table", () => {
  it("gives every task its routes, and each route resolves to a priced model", () => {
    expect(Object.keys(routes).sort()).toEqual([...TASKS].sort());
    for (const task of TASKS) {
      expect(routes[task].length, task).toBeGreaterThan(0);
      for (const route of routes[task]) {
        const model = modelOf(route);
        expect(typeof model === "string" ? model : model.modelId).toBe(
          idOf(route),
        );
        expect(priceOf(idOf(route)), route).toBeDefined();
      }
    }
  });

  it("uses Anthropic's small model for the chat and the large one for pages", () => {
    expect(idOf(routesFor("chat")[0])).toBe("claude-haiku-5-5");
    expect(idOf(routesFor("generate")[0])).toBe("claude-sonnet-5-5");
  });
});

describe("aiModel", () => {
  it("refuses a model its provider doesn't list, naming the choices", () => {
    expect(() => aiModel("anthropic", "claude-haiku-typo")).toThrow(
      /claude-haiku-typo.*claude-haiku-5-5/,
    );
    expect(() => aiModel("openai", "claude-haiku-5-5")).toThrow(/gpt-5\.4/);
  });
});

describe("ROUTES", () => {
  it("puts an override first and keeps the task's other routes behind it", () => {
    const overrides = parseRoutes("chat=anthropic/large");
    expect(routesFor("chat", overrides)).toEqual([
      "anthropic/large",
      "anthropic/small",
    ]);
    expect(routesFor("triage", overrides)).toEqual(routes.triage);
  });

  it("takes several pairs, with spaces", () => {
    expect(parseRoutes(" chat=openai/small , judge=anthropic/large ")).toEqual({
      chat: "openai/small",
      judge: "anthropic/large",
    });
  });

  it("is no override when empty", () => {
    expect(parseRoutes(undefined)).toEqual({});
    expect(parseRoutes("")).toEqual({});
  });

  it("refuses a pair that names no task or no route, listing both", () => {
    for (const bad of [
      "chat=anthropic/medium",
      "titles=anthropic/small",
      "chat",
      "chat=",
    ]) {
      expect(() => parseRoutes(bad), bad).toThrow(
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
