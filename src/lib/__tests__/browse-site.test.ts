import { describe, expect, it, vi } from "vitest";

import { BROWSE_SITE_STEPS, browseSiteTool } from "@/lib/browse-site";
import { WebError } from "@/lib/web";
import { fakeBrowser } from "@/test/fake-browser";
import { type AgentStep, mockAgentModel } from "@/test/mock-model";

// No Chrome and no network: a fake browser, a scripted model that answers
// one action per call (as JSON text, the way Output.object reads it), and a
// stubbed page reader.

const URL = "https://portal.vendor.example/invoices";
const TASK = "Find the payment status of invoice INV-4411.";
const PAGE = { title: "Invoice portal", text: "Enter an invoice number." };

const act = (next: unknown): AgentStep => ({ say: JSON.stringify({ next }) });
const DONE = act({
  action: "done",
  result: "Paid on 2026-09-10 by ACH, reference FS-88213",
  why: "The status is on screen.",
});
const GIVE_UP = act({
  action: "give_up",
  reason: "The portal asks for a login.",
  why: "A login form covers the page.",
});
const CLICK = act({ action: "click", x: 300, y: 120, why: "Focus the field." });

describe("browse_site", () => {
  it("returns the agent's result when it is done", async () => {
    const { browser, calls } = fakeBrowser();
    const spent = vi.fn();
    const site = browseSiteTool({
      model: mockAgentModel(DONE),
      open: async () => browser,
      read: async () => PAGE,
      spend: spent,
    });
    expect(await site.run({ url: URL, task: TASK })).toBe(
      "Paid on 2026-09-10 by ACH, reference FS-88213",
    );
    expect(calls).toEqual([`goto ${URL}`, "close"]);
    // 1 model call, priced on Haiku.
    expect(spent).toHaveBeenCalledTimes(1);
    expect(spent.mock.calls[0][0]).toMatchObject({
      inputTokens: 10,
      outputTokens: 5,
    });
    expect(spent.mock.calls[0][0].dollars).toBeGreaterThan(0);
  });

  it("falls back to the page's text when the agent gives up, without a retry", async () => {
    const open = vi.fn(async () => fakeBrowser().browser);
    const site = browseSiteTool({
      model: mockAgentModel(GIVE_UP),
      open,
      read: async () => PAGE,
    });
    expect(await site.run({ url: URL, task: TASK })).toBe(
      "The browser could not finish (gave_up: The portal asks for a login.). The page's text instead:\n\nInvoice portal\n\nEnter an invoice number.",
    );
    expect(open).toHaveBeenCalledTimes(1);
  });

  it(`falls back when the agent runs out of its ${BROWSE_SITE_STEPS} steps`, async () => {
    const { browser, calls } = fakeBrowser();
    const site = browseSiteTool({
      model: mockAgentModel(CLICK),
      open: async () => browser,
      read: async () => PAGE,
    });
    expect(await site.run({ url: URL, task: TASK })).toMatch(
      /^The browser could not finish \(stopped: Stopped after 8 steps\)\. The page's text instead:/,
    );
    expect(calls.filter((c) => c.startsWith("click"))).toHaveLength(8);
  });

  it("opens a new browser when the first one throws, and closes both", async () => {
    const first = fakeBrowser({ screenshotsBeforeCrash: 1 });
    const second = fakeBrowser();
    const open = vi
      .fn()
      .mockResolvedValueOnce(first.browser)
      .mockResolvedValueOnce(second.browser);
    const spent = vi.fn();
    const site = browseSiteTool({
      model: mockAgentModel(CLICK, DONE),
      open,
      read: async () => PAGE,
      spend: spent,
    });
    expect(await site.run({ url: URL, task: TASK })).toBe(
      "Paid on 2026-09-10 by ACH, reference FS-88213",
    );
    expect(open).toHaveBeenCalledTimes(2);
    expect(first.calls).toEqual([`goto ${URL}`, "click 300,120", "close"]);
    expect(second.calls).toEqual([`goto ${URL}`, "close"]);
    // The failed attempt's call is on the bill too.
    expect(spent).toHaveBeenCalledTimes(2);
  });

  it("gives up after 2 failed launches, with the error and the page's text", async () => {
    const open = vi.fn(async () => {
      throw new Error("Chromium distribution 'chrome' is not found");
    });
    const site = browseSiteTool({
      model: mockAgentModel(DONE),
      open,
      read: async () => PAGE,
    });
    expect(await site.run({ url: URL, task: TASK })).toMatch(
      /^The browser could not finish \(failed: Chromium distribution 'chrome' is not found\)\. The page's text instead:/,
    );
    expect(open).toHaveBeenCalledTimes(2);
  });

  it("never throws, even when the page can't be read either", async () => {
    const site = browseSiteTool({
      model: mockAgentModel(GIVE_UP),
      open: async () => fakeBrowser().browser,
      read: async () => {
        throw new WebError("The page answered 404.");
      },
    });
    expect(await site.run({ url: URL, task: TASK })).toBe(
      "The browser could not finish (gave_up: The portal asks for a login.), and the page's text could not be read either: The page answered 404.",
    );
  });

  it("doesn't retry once the caller's time is up", async () => {
    const controller = new AbortController();
    const open = vi.fn(async () => {
      controller.abort();
      throw new Error("Timed out opening the browser.");
    });
    const site = browseSiteTool({
      model: mockAgentModel(DONE),
      open,
      read: async () => PAGE,
    });
    await site.run({ url: URL, task: TASK }, { signal: controller.signal });
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("opens no browser and reads no page once the caller's time is up", async () => {
    const open = vi.fn();
    const read = vi.fn(async () => PAGE);
    const site = browseSiteTool({ model: mockAgentModel(DONE), open, read });
    const result = await site.run(
      { url: URL, task: TASK },
      { signal: AbortSignal.abort() },
    );
    expect(open).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
    expect(result).toMatch(
      /^The browser could not finish \(failed: .*time.*\)\.$/,
    );
  });
});
