import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { MAX_PAGE_CHARS, nextLink, scrape, Supplier } from "@/lib/scrape";
import { WebError } from "@/lib/web";

// No network: a fake DNS, a fake fetch serving pages by address, and a
// scripted model that answers by the page it is shown.

const BASE = "https://suppliers.example.com/list";
const lookup = async () => ["93.184.215.14"];

function site(pages: Record<string, string | number>): typeof fetch {
  return async (input) => {
    const url = String(input instanceof Request ? input.url : input);
    const page = pages[url];
    if (page === undefined || typeof page === "number") {
      return new Response("gone", { status: page ?? 404 });
    }
    return new Response(page, {
      status: 200,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  };
}

// Answers each call with the items listed for the page in its prompt, and
// keeps the prompts it was given.
function modelByPage(answers: Record<string, unknown[]>) {
  const prompts: string[] = [];
  const model = new MockLanguageModelV4({
    modelId: "claude-haiku-5-5",
    doGenerate: async ({ prompt }) => {
      const text = JSON.stringify(prompt);
      prompts.push(text);
      const url = /Page: (\S+?)\\n/.exec(text)?.[1] ?? "";
      return {
        content: [
          { type: "text", text: JSON.stringify({ items: answers[url] ?? [] }) },
        ],
        finishReason: { unified: "stop", raw: undefined },
        usage: {
          inputTokens: {
            total: 1000,
            noCache: 1000,
            cacheRead: undefined,
            cacheWrite: undefined,
          },
          outputTokens: { total: 100, text: 100, reasoning: undefined },
        },
        warnings: [],
      };
    },
  });
  return { model, prompts };
}

const supplier = (name: string, hours: string | null = null) => ({
  name,
  hours,
  services: null,
  prices: null,
  contact: null,
});

describe("nextLink", () => {
  it.each([
    [
      '<link rel="next" href="/list?page=2">',
      "https://suppliers.example.com/list?page=2",
    ],
    [
      "<a href='?p=2' class='morelink' rel='next'>More</a>",
      "https://suppliers.example.com/list?p=2",
    ],
    [
      '<a rel="nofollow next" href="page/2">2</a>',
      "https://suppliers.example.com/page/2",
    ],
    ['<a href="/list/2">Next</a>', "https://suppliers.example.com/list/2"],
    [
      '<a href="/list/2">Next page ›</a>',
      "https://suppliers.example.com/list/2",
    ],
    [
      '<a href="/list/2"><span>More</span></a>',
      "https://suppliers.example.com/list/2",
    ],
    [
      '<a href="/archive?before=9">Older posts</a>',
      "https://suppliers.example.com/archive?before=9",
    ],
    ['<a href="/list/2">›</a>', "https://suppliers.example.com/list/2"],
    ['<a href="/list/2">»</a>', "https://suppliers.example.com/list/2"],
    [
      '<a href="https://other.example.org/p2">next</a>',
      "https://other.example.org/p2",
    ],
    [
      '<a href="/list?page=2&amp;sort=name">Next</a>',
      "https://suppliers.example.com/list?page=2&sort=name",
    ],
  ])("finds %s", (html, expected) => {
    expect(nextLink(`<p>x</p>${html}<p>y</p>`, BASE)).toBe(expected);
  });

  it.each([
    ['<a href="/about">More about us</a>'],
    ['<a href="/prev">« Previous</a>'],
    ['<a href="#">Next</a>'],
    ['<a href="javascript:void(0)">Next</a>'],
    ['<a href="mailto:a@example.com">More</a>'],
    ["<p>No links at all</p>"],
  ])("finds nothing in %s", (html) => {
    expect(nextLink(html, BASE)).toBeNull();
  });

  it("drops the fragment from the next link", () => {
    const html = '<a href="/list?page=2#results">Next</a>';
    expect(nextLink(html, BASE)).toBe(
      "https://suppliers.example.com/list?page=2",
    );
  });

  it("prefers rel=next to a link's text", () => {
    const html = '<a href="/a">Next</a><a rel="next" href="/b">2</a>';
    expect(nextLink(html, BASE)).toBe("https://suppliers.example.com/b");
  });
});

describe("scrape", () => {
  const PAGE_1 = `<html><head><title>Suppliers</title></head><body>
    <h2>Acme Freight</h2><p>Mon–Fri 8am–5pm</p>
    <a href="/list?page=2">Next</a></body></html>`;
  const PAGE_2 = `<html><body><h2>Brightline Packaging</h2>
    <a href="/list?page=3">Next</a></body></html>`;
  const PAGE_3 = `<html><body><h2>Cobalt Pallets</h2></body></html>`;
  const pages = {
    [BASE]: PAGE_1,
    [`${BASE}?page=2`]: PAGE_2,
    [`${BASE}?page=3`]: PAGE_3,
  };
  const answers = {
    [BASE]: [supplier("Acme Freight", "Mon–Fri 8am–5pm")],
    [`${BASE}?page=2`]: [supplier("Brightline Packaging")],
    [`${BASE}?page=3`]: [supplier("Cobalt Pallets")],
  };

  it("reads one page by default, and sends the model the page's text", async () => {
    const { model, prompts } = modelByPage(answers);
    const result = await scrape(BASE, Supplier, model, {
      fetch: site(pages),
      lookup,
    });

    expect(result.items).toEqual([supplier("Acme Freight", "Mon–Fri 8am–5pm")]);
    expect(result.pages).toHaveLength(1);
    expect(prompts[0]).toContain("Acme Freight");
    expect(prompts[0]).not.toContain("<h2>");
    // The <title> is in <head>, which the text drops: it is sent on its own.
    expect(prompts[0]).toContain("Title: Suppliers");
  });

  it("follows the next link up to `pages` pages, in order", async () => {
    const { model } = modelByPage(answers);
    const seen: string[] = [];
    const result = await scrape(BASE, Supplier, model, {
      fetch: site(pages),
      lookup,
      pages: 2,
      onPage: (page) => seen.push(page.url),
    });

    expect(result.items.map((s) => s.name)).toEqual([
      "Acme Freight",
      "Brightline Packaging",
    ]);
    expect(seen).toEqual([BASE, `${BASE}?page=2`]);
    expect(result.pages.map((p) => p.items)).toEqual([1, 1]);
    // Haiku's price on 1,000 tokens in and 100 out, twice.
    expect(result.dollars).toBeGreaterThan(0);
  });

  it("stops at the last page, and at `limit` records", async () => {
    const all = await scrape(BASE, Supplier, modelByPage(answers).model, {
      fetch: site(pages),
      lookup,
      pages: 10,
    });
    expect(all.items).toHaveLength(3);
    expect(all.pages).toHaveLength(3);

    const two = await scrape(BASE, Supplier, modelByPage(answers).model, {
      fetch: site(pages),
      lookup,
      pages: 10,
      limit: 2,
    });
    expect(two.items.map((s) => s.name)).toEqual([
      "Acme Freight",
      "Brightline Packaging",
    ]);
    expect(two.pages).toHaveLength(2);

    const one = await scrape(
      BASE,
      Supplier,
      modelByPage({
        [BASE]: [supplier("A"), supplier("B"), supplier("C")],
      }).model,
      { fetch: site(pages), lookup, limit: 2 },
    );
    expect(one.items).toHaveLength(2);
    expect(one.pages.map((p) => p.items)).toEqual([2]);
  });

  it("reports the cost as unknown for a model with no listed price", async () => {
    const { model } = modelByPage(answers);
    Object.defineProperty(model, "modelId", { value: "unlisted-model" });
    const result = await scrape(BASE, Supplier, model, {
      fetch: site(pages),
      lookup,
    });
    expect(result.items).toHaveLength(1);
    expect(result.dollars).toBeUndefined();
  });

  it("waits delayMs between pages, not before the first", async () => {
    const waits: number[] = [];
    await scrape(BASE, Supplier, modelByPage(answers).model, {
      fetch: site(pages),
      lookup,
      pages: 3,
      delayMs: 30_000,
      sleep: async (ms) => {
        waits.push(ms);
      },
    });
    expect(waits).toEqual([30_000, 30_000]);
  });

  it("doesn't loop on a page that calls itself next", async () => {
    const loop = { [BASE]: `<p>Acme</p><a href="${BASE}">Next</a>` };
    const result = await scrape(BASE, Supplier, modelByPage(answers).model, {
      fetch: site(loop),
      lookup,
      pages: 5,
    });
    expect(result.pages).toHaveLength(1);
  });

  it("doesn't read a page again for a next link to its own #top", async () => {
    const top = `<p>Acme</p><a href="${BASE}#top">Next</a>`;
    const result = await scrape(BASE, Supplier, modelByPage(answers).model, {
      fetch: site({ [BASE]: top, [`${BASE}#top`]: top }),
      lookup,
      pages: 5,
    });
    expect(result.pages).toHaveLength(1);
  });

  it.each([
    [{ pages: 0 }],
    [{ pages: 1.5 }],
    [{ limit: 0 }],
    [{ limit: -3 }],
    [{ limit: Number.NaN }],
  ])("refuses %o instead of returning nothing", async (bad) => {
    await expect(
      scrape(BASE, Supplier, modelByPage(answers).model, {
        fetch: site(pages),
        lookup,
        ...bad,
      }),
    ).rejects.toThrow(RangeError);
  });

  it("stops when a next link redirects to a page already read", async () => {
    const send: typeof fetch = async (input) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url === `${BASE}?page=2`) {
        return new Response(null, { status: 302, headers: { location: BASE } });
      }
      return site(pages)(input);
    };
    const { model, prompts } = modelByPage(answers);
    const result = await scrape(BASE, Supplier, model, {
      fetch: send,
      lookup,
      pages: 5,
    });
    expect(result.pages).toHaveLength(1);
    expect(result.items).toHaveLength(1);
    expect(prompts).toHaveLength(1);
  });

  it("throws a WebError on a 404", async () => {
    await expect(
      scrape(`${BASE}?page=9`, Supplier, modelByPage(answers).model, {
        fetch: site(pages),
        lookup,
      }),
    ).rejects.toThrow(WebError);
    await expect(
      scrape(`${BASE}?page=9`, Supplier, modelByPage(answers).model, {
        fetch: site(pages),
        lookup,
      }),
    ).rejects.toThrow(/answered 404/);
  });

  it("refuses a private address before fetching", async () => {
    await expect(
      scrape("http://127.0.0.1/admin", Supplier, modelByPage(answers).model, {
        fetch: site(pages),
        lookup,
      }),
    ).rejects.toThrow(/private or local/);
  });

  it("rejects records that don't fit the schema", async () => {
    const { model } = modelByPage({ [BASE]: [{ name: 42 }] });
    await expect(
      scrape(BASE, Supplier, model, { fetch: site(pages), lookup }),
    ).rejects.toThrow();
  });

  it("works with any schema, and cuts a long page to MAX_PAGE_CHARS", async () => {
    const Story = z.object({
      title: z.string(),
      points: z.number().nullable(),
    });
    const long = `<p>${"word ".repeat(MAX_PAGE_CHARS)}</p>`;
    const { model, prompts } = modelByPage({
      [BASE]: [{ title: "A story", points: 12 }],
    });
    const result = await scrape(BASE, Story, model, {
      fetch: site({ [BASE]: long }),
      lookup,
    });
    expect(result.items).toEqual([{ title: "A story", points: 12 }]);
    expect(result.pages[0].truncated).toBe(true);
    expect(prompts[0].length).toBeLessThan(MAX_PAGE_CHARS + 5_000);
  });
});
