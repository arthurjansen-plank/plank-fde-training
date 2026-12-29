import { generateText } from "ai";
import { afterEach, describe, expect, it, vi } from "vitest";

import { priceOf } from "@/lib/providers";
import {
  aiModel,
  idOf,
  ROUTE_NAMES,
  modelOf,
  parseOutage,
  parseRoutes,
  routes,
  routesFor,
  TASKS,
} from "@/lib/routing";
import { defaults, resolve } from "@/lib/settings";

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

describe("the measured choices (D18)", () => {
  it("triages on the large model, and chats and extracts on the small one", () => {
    expect(routes.triage[0]).toBe("anthropic/large");
    expect(routes.chat[0]).toBe("anthropic/small");
    expect(routes.extract[0]).toBe("anthropic/small");
  });
});

describe("the judge (D19)", () => {
  it("judges on the large model only (D19)", () => {
    expect(routes.judge).toEqual(["anthropic/large"]);
  });

  it("keeps the judge without a fallback behind a ROUTES override (D19)", () => {
    const { routes } = resolve(defaults, undefined, "judge=anthropic/small");
    expect(routes.judge).toEqual(["anthropic/small"]);
  });
});

describe("ROUTES", () => {
  it("puts an override first and keeps the task's other routes behind it", () => {
    const settings = resolve(defaults, undefined, "chat=anthropic/large");
    expect(settings.routes.chat).toEqual([
      "anthropic/large",
      "anthropic/small",
    ]);
    expect(settings.routes.triage).toEqual(routes.triage);
  });

  it("takes several pairs, with spaces", () => {
    const settings = resolve(
      defaults,
      undefined,
      " chat=openai/small , judge=anthropic/large ",
    );
    expect(settings.routes.chat[0]).toBe("openai/small");
    expect(settings.routes.judge).toEqual(["anthropic/large"]);
  });

  it("is no override when empty", () => {
    expect(resolve(defaults, undefined, undefined)).toEqual(defaults);
    expect(resolve(defaults, undefined, "")).toEqual(defaults);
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

describe("OUTAGE", () => {
  it("takes providers and listed models, and refuses a name it doesn't know", () => {
    expect([...parseOutage(" anthropic, gpt-5.4 ")]).toEqual([
      "anthropic",
      "gpt-5.4",
    ]);
    expect(parseOutage(undefined).size).toBe(0);
    expect(() => parseOutage("claude-haiku")).toThrow(
      /OUTAGE has "claude-haiku"\. Name a provider or a model among anthropic, openai, /,
    );
  });
});

describe("modelFor with a model down", () => {
  afterEach(() => vi.unstubAllEnvs());

  // A fake Anthropic API that answers with the model it was asked for.
  async function ask(outage: string[]) {
    vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-test-key");
    vi.stubEnv("ANTHROPIC_AUTH", "");
    vi.resetModules();
    const { modelFor: fresh } = await import("../routing");
    const asked: string[] = [];
    const fetchMock = vi.fn<typeof fetch>(async (_url, init) => {
      const { model } = JSON.parse(String(init?.body)) as { model: string };
      asked.push(model);
      return Response.json({
        id: "msg_1",
        type: "message",
        role: "assistant",
        model,
        content: [{ type: "text", text: `answered by ${model}` }],
        stop_reason: "end_turn",
        usage: { input_tokens: 1, output_tokens: 1 },
      });
    });
    const model = fresh("chat", { fetch: fetchMock, outage: new Set(outage) });
    const result = await generateText({ model, prompt: "hi", maxRetries: 0 })
      .then((r) => r.text)
      .catch((e: unknown) => (e instanceof Error ? e.message : "?"));
    return { result, asked };
  }

  it("answers from the chat's next route when its first model is down", async () => {
    expect(await ask(["claude-haiku-5-5"])).toEqual({
      result: "answered by claude-sonnet-5-5",
      asked: ["claude-sonnet-5-5"],
    });
  });

  it("fails with the last model's reason when the provider is down, sending nothing", async () => {
    expect(await ask(["anthropic"])).toEqual({
      result: "Simulated outage of claude-sonnet-5-5",
      asked: [],
    });
  });
});
