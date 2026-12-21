import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it, vi } from "vitest";

import { type Action, browse, browsePrompt } from "@/lib/browse";
import { type Browser, BrowserError } from "@/lib/browser-agent";

// No browser and no network: a fake Browser that records what it is asked
// to do, and a scripted model that answers one action per call.

const START = "https://portal.vendor.example/invoices";
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);

function fakeBrowser(fail: Partial<Record<keyof Browser, string>> = {}) {
  const calls: string[] = [];
  let url = START;
  const record = (call: string, method: keyof Browser) => {
    calls.push(call);
    if (fail[method]) throw new BrowserError(fail[method]);
  };
  const browser: Browser = {
    goto: async (to) => {
      record(`goto ${to}`, "goto");
      url = to;
    },
    screenshot: async () => PNG,
    click: async (x, y) => record(`click ${x},${y}`, "click"),
    type: async (text) => record(`type ${text}`, "type"),
    press: async (key) => record(`press ${key}`, "press"),
    scroll: async (dy) => record(`scroll ${dy}`, "scroll"),
    wait: async (ms) => record(`wait ${ms}`, "wait"),
    url: () => url,
    close: async () => record("close", "close"),
  };
  return { browser, calls };
}

// Answers each call with the next action, the last one repeating; keeps
// each call's prompt.
function scriptedModel(...actions: Action[]) {
  let call = 0;
  const prompts: unknown[] = [];
  const model = new MockLanguageModelV4({
    modelId: "claude-haiku-5-5",
    doGenerate: async ({ prompt }) => {
      prompts.push(prompt);
      const next = actions[Math.min(call, actions.length - 1)];
      call += 1;
      return {
        content: [{ type: "text", text: JSON.stringify({ next }) }],
        finishReason: { unified: "stop", raw: undefined },
        usage: {
          inputTokens: {
            total: 1200,
            noCache: 1200,
            cacheRead: undefined,
            cacheWrite: undefined,
          },
          outputTokens: { total: 40, text: 40, reasoning: undefined },
        },
        warnings: [],
      };
    },
  });
  return { model, prompts };
}

const LOOKUP: Action[] = [
  { action: "click", x: 300, y: 120, why: "Focus the invoice field." },
  { action: "type", text: "INV-4411", why: "Enter the invoice number." },
  { action: "click", x: 420, y: 120, why: "Press Look up." },
  {
    action: "done",
    result: "Paid on 2026-09-10 by ACH, reference FS-88213",
    why: "The status is on screen.",
  },
];

describe("browse", () => {
  it("runs 4 steps to done: each action in the browser, the answer back", async () => {
    const { browser, calls } = fakeBrowser();
    const { model, prompts } = scriptedModel(...LOOKUP);
    const seen: string[] = [];
    const spent: number[] = [];

    const result = await browse(
      "Find the payment status of invoice INV-4411.",
      START,
      model,
      browser,
      {
        on: {
          step: (step) => seen.push(step.action.action),
          spend: (usage) => spent.push(usage.inputTokens),
        },
      },
    );

    expect(result.status).toBe("done");
    expect(result.text).toBe("Paid on 2026-09-10 by ACH, reference FS-88213");
    expect(calls).toEqual(["click 300,120", "type INV-4411", "click 420,120"]);
    expect(seen).toEqual(["click", "type", "click", "done"]);
    // Each model call's tokens, as they were spent.
    expect(spent).toEqual([1200, 1200, 1200, 1200]);
    expect(result.steps).toHaveLength(4);
    expect(result.inputTokens).toBe(4 * 1200);
    expect(result.dollars).toBeGreaterThan(0);

    // Each call gets the task, the address, the actions so far and the
    // screenshot as a PNG file part.
    const last = JSON.stringify(prompts[3]);
    expect(last).toContain("INV-4411");
    expect(last).toContain(START);
    expect(last).toContain("3. click 420,120 (Press Look up.)");
    expect(last).toContain("image/png");
  });

  it("ends on give_up with the reason", async () => {
    const { browser, calls } = fakeBrowser();
    const { model } = scriptedModel({
      action: "give_up",
      reason: "The portal asks for a login I don't have.",
      why: "A login form fills the screen.",
    });

    const result = await browse("Find INV-4411.", START, model, browser);

    expect(result.status).toBe("gave_up");
    expect(result.text).toBe("The portal asks for a login I don't have.");
    expect(result.steps).toHaveLength(1);
    expect(calls).toEqual([]);
  });

  it("stops at the step limit", async () => {
    const { browser, calls } = fakeBrowser();
    const { model } = scriptedModel({
      action: "scroll",
      dy: 500,
      why: "Look further down.",
    });

    const result = await browse("Find INV-4411.", START, model, browser, {
      maxSteps: 3,
    });

    expect(result.status).toBe("stopped");
    expect(result.text).toBe("Stopped after 3 steps");
    expect(calls).toEqual(["scroll 500", "scroll 500", "scroll 500"]);
  });

  it("refuses a step limit below 1", async () => {
    for (const maxSteps of [0, -1, 1.5, NaN]) {
      const { browser } = fakeBrowser();
      const screenshot = vi.spyOn(browser, "screenshot");
      const { model } = scriptedModel(...LOOKUP);

      const run = browse("Find INV-4411.", START, model, browser, { maxSteps });

      await expect(run).rejects.toThrow(RangeError);
      await expect(run).rejects.toThrow("maxSteps");
      expect(screenshot).not.toHaveBeenCalled();
    }
  });

  it("hands a failed action back to the model as an error, and goes on", async () => {
    const { browser } = fakeBrowser({
      goto: "http://127.0.0.1/ is outside this browser's bounds",
    });
    const { model, prompts } = scriptedModel(
      { action: "goto", url: "http://127.0.0.1/", why: "Try the admin page." },
      { action: "give_up", reason: "Nowhere else to look.", why: "Blocked." },
    );

    const result = await browse("Find INV-4411.", START, model, browser);

    expect(result.steps[0].error).toMatch(/outside this browser's bounds/);
    expect(JSON.stringify(prompts[1])).toContain(
      "failed: http://127.0.0.1/ is outside this browser's bounds",
    );
    expect(result.status).toBe("gave_up");
  });

  it("opens the start address when the browser is elsewhere", async () => {
    const { browser, calls } = fakeBrowser();
    await browser.goto("about:blank");
    const { model } = scriptedModel({
      action: "give_up",
      reason: "x",
      why: "y",
    });
    await browse("Find INV-4411.", START, model, browser);
    expect(calls).toEqual(["goto about:blank", `goto ${START}`]);
  });

  it("refuses an action outside the screen", async () => {
    const { browser } = fakeBrowser();
    const { model } = scriptedModel({
      action: "click",
      x: 5000,
      y: 10,
      why: "Off the screen.",
    } as Action);
    await expect(browse("Find it.", START, model, browser)).rejects.toThrow();
  });
});

describe("browsePrompt", () => {
  it("says so when there are no actions yet", () => {
    expect(browsePrompt("Find it.", START, [])).toContain("None yet.");
  });
});
