import { describe, expect, it } from "vitest";
import { z } from "zod";

import { scrape } from "@/lib/scrape";
import { chatModel } from "@/lib/web-chat";

// The scraper on a real site and the real small model: run with
// npm run test:live, never npm test. Hacker News shows 30 stories a page, so
// more than 30 proves the scraper followed the "More" link to page 2.
// Its robots.txt asks for 30 seconds between requests, so the test waits.

const MODEL = "claude-haiku-5-5";

const Story = z.object({
  title: z.string().describe("The story's title, as written."),
  points: z
    .number()
    .nullable()
    .describe("Its points, as a number; null if not shown (job posts)."),
});

describe("scrape() on Hacker News", () => {
  it(`${MODEL} reads more than 30 stories across the first 2 pages`, async () => {
    const result = await scrape(
      "https://news.ycombinator.com/",
      Story,
      chatModel({ provider: "anthropic", model: MODEL }),
      { pages: 2, delayMs: 30_000 },
    );
    console.info(
      `${result.items.length} stories from ${result.pages.map((p) => `${p.url} (${p.items})`).join(", ")}, $${result.dollars?.toFixed(4)}`,
    );

    expect(result.pages).toHaveLength(2);
    expect(result.pages[1].url).toMatch(/news\.ycombinator\.com\/.*p=2/);
    expect(result.items.length).toBeGreaterThan(30);
    expect(result.items.every((s) => s.title.length > 0)).toBe(true);
    expect(result.dollars).toBeLessThan(0.02);
  }, 150_000);
});
