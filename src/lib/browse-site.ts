import type { LanguageModel } from "ai";
import { z } from "zod";

import { browse, type BrowseResult } from "@/lib/browse";
import { type Browser, chromeBrowser } from "@/lib/browser-agent";
import { tool } from "@/lib/tool";
import { readPage } from "@/lib/web";
import { costOf } from "@/lib/providers";

// The web specialist's browser: the Day 14 agent (browse) as a tool, with a
// fallback so the analyst always gets an answer.
//
//   open the browser ─▶ browse (≤ 8 steps) ─▶ done: the agent's result
//        │ throws (Chrome didn't start, a page hung)
//        └─▶ once more, with a new browser
//   gave_up, stopped, or thrown twice ─▶ the page's text (readPage), named
//
// Only a thrown error is retried: it may be transient. An agent that gave up
// or ran out of steps would do the same again; it needs another route to
// the content, so it gets the page's text.

export const BROWSE_SITE_STEPS = 8;
const ATTEMPTS = 2;

// Opens a browser at an address; chromeBrowser by default.
export type OpenBrowser = (start: string) => Promise<Browser>;

export type BrowseSiteOptions = {
  // The model that reads the screenshots.
  model: LanguageModel;
  open?: OpenBrowser;
  // Reads the page as text; readPage by default.
  read?: (
    url: string,
    signal?: AbortSignal,
  ) => Promise<{ title: string; text: string }>;
  // Each model call's tokens and dollars, as they are spent, attempts that
  // failed midway included.
  spend?(usage: {
    inputTokens: number;
    outputTokens: number;
    dollars: number;
  }): void;
};

const message = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

export function browseSiteTool(options: BrowseSiteOptions) {
  const open = options.open ?? ((start: string) => chromeBrowser(start));
  const read =
    options.read ??
    ((url: string, signal?: AbortSignal) => readPage(url, { signal }));
  const modelId =
    typeof options.model === "string" ? options.model : options.model.modelId;

  return tool({
    name: "browse_site",
    access: "agent",
    description:
      "Opens the page in a real browser and works it like a person, from screenshots: clicks, types, scrolls. Call it when the answer only appears after using the page (a search box, a form, a button), when the page is drawn by JavaScript, or when read_url can't open the address. For a plain page, read_url is faster and cheaper.",
    input: z.object({
      url: z
        .string()
        .min(1)
        .describe("The page to open: its full address, as given."),
      task: z
        .string()
        .min(1)
        .max(1_000)
        .describe("What to do on the page and what to report, in full."),
    }),
    async run({ url, task }, { signal } = {}) {
      let result: BrowseResult | undefined;
      let failure = "";
      for (let attempt = 1; attempt <= ATTEMPTS && !result; attempt += 1) {
        // The caller's deadline has passed (the agent ran out of time):
        // start no Chrome that would outlive the investigation.
        if (signal?.aborted) {
          failure = "the investigation's time ran out";
          break;
        }
        let browser: Browser | undefined;
        try {
          browser = await open(url);
          result = await browse(task, url, options.model, browser, {
            maxSteps: BROWSE_SITE_STEPS,
            signal,
            on: {
              spend: (usage) =>
                options.spend?.({
                  ...usage,
                  dollars: costOf(modelId, usage) ?? 0,
                }),
            },
          });
        } catch (error) {
          failure = message(error);
          // The caller's deadline: no time for another attempt.
          if (signal?.aborted) break;
        } finally {
          await browser?.close().catch(() => {});
        }
      }

      if (result?.status === "done") return result.text;
      const outcome = result
        ? `${result.status}: ${result.text}`
        : `failed: ${failure}`;
      if (signal?.aborted) return `The browser could not finish (${outcome}).`;
      try {
        const page = await read(url, signal);
        return `The browser could not finish (${outcome}). The page's text instead:\n\n${page.title ? `${page.title}\n\n` : ""}${page.text}`;
      } catch (error) {
        return `The browser could not finish (${outcome}), and the page's text could not be read either: ${message(error)}`;
      }
    },
  });
}
