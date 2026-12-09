import { describe, expect, it, vi } from "vitest";

import {
  BRAVE_SEARCH_URL,
  checkUrl,
  htmlToText,
  isPublicAddress,
  MAX_BYTES,
  MAX_CHARS,
  readPage,
  searchWeb,
  WebError,
} from "@/lib/web";

// No network: a fake DNS and a fake fetch.

const PUBLIC_IP = "93.184.215.14";
const dns = (table: Record<string, string[]>) => async (host: string) => {
  const addresses = table[host];
  if (!addresses) throw new Error("ENOTFOUND");
  return addresses;
};
const publicDns = dns({ "example.com": [PUBLIC_IP] });

function page(body: BodyInit, init: ResponseInit = {}) {
  return new Response(body, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8" },
    ...init,
  });
}

function redirect(location: string, status = 302) {
  return new Response(null, { status, headers: { location } });
}

describe("checkUrl", () => {
  it.each([
    ["ftp://example.com/file", "Only http and https"],
    ["file:///etc/passwd", "Only http and https"],
    ["javascript:alert(1)", "Only http and https"],
    ["not a url", "not a valid URL"],
    ["https://user:secret@example.com/", "user name or password"],
    ["http://localhost:3000/", "private or local"],
    ["http://api.localhost/", "private or local"],
    ["http://metadata.google.internal/", "private or local"],
    ["http://printer.local/", "private or local"],
    ["http://127.0.0.1/", "private or local"],
    ["http://2130706433/", "private or local"], // 127.0.0.1 as one number
    ["http://0x7f.1/", "private or local"], // 127.0.0.1 in hex
    ["http://10.0.0.5/", "private or local"],
    ["http://172.16.4.1/", "private or local"],
    ["http://192.168.1.1/", "private or local"],
    ["http://100.64.0.1/", "private or local"],
    ["http://169.254.169.254/latest/meta-data/", "private or local"],
    ["http://0.0.0.0/", "private or local"],
    ["http://[::1]/", "private or local"],
    ["http://[::ffff:127.0.0.1]/", "private or local"],
    ["http://[fd00::1]/", "private or local"],
    ["http://[fe80::1]/", "private or local"],
  ])("refuses %s", async (url, message) => {
    await expect(checkUrl(url, publicDns)).rejects.toThrow(WebError);
    await expect(checkUrl(url, publicDns)).rejects.toThrow(message);
  });

  it("refuses a public-looking name that resolves to a private address", async () => {
    const rebind = dns({ "evil.example": [PUBLIC_IP, "10.0.0.1"] });
    await expect(checkUrl("https://evil.example/", rebind)).rejects.toThrow(
      "private or local",
    );
  });

  it("explains a name that doesn't resolve", async () => {
    await expect(checkUrl("https://nope.example/", publicDns)).rejects.toThrow(
      "could not be found",
    );
  });

  it("accepts a public page", async () => {
    const url = await checkUrl("https://example.com/a?b=1", publicDns);
    expect(url.toString()).toBe("https://example.com/a?b=1");
  });

  it("knows public from private addresses", () => {
    expect(isPublicAddress(PUBLIC_IP)).toBe(true);
    expect(isPublicAddress("2606:4700::1111")).toBe(true);
    expect(isPublicAddress("100.127.255.255")).toBe(false);
    expect(isPublicAddress("100.128.0.1")).toBe(true);
    expect(isPublicAddress("not-an-ip")).toBe(false);
  });
});

describe("readPage", () => {
  it("returns the title and the text of a page", async () => {
    const fetch = vi.fn(async () =>
      page(
        "<html><head><title>Refunds &amp; returns</title><style>p{}</style></head>" +
          "<body><h1>Refunds</h1><p>Up to <b>$200</b>.</p><script>alert(1)</script></body></html>",
      ),
    );
    const result = await readPage("https://example.com/", {
      fetch,
      lookup: publicDns,
    });
    expect(result).toEqual({
      url: "https://example.com/",
      title: "Refunds & returns",
      text: "Refunds\nUp to $200.",
      truncated: false,
    });
    expect(fetch).toHaveBeenCalledWith(
      new URL("https://example.com/"),
      expect.objectContaining({ redirect: "manual" }),
    );
  });

  it("follows redirects by hand, checking every hop", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(redirect("/moved"))
      .mockResolvedValueOnce(page("<p>Here</p>"));
    const result = await readPage("https://example.com/old", {
      fetch,
      lookup: publicDns,
    });
    expect(result.url).toBe("https://example.com/moved");
    expect(result.text).toBe("Here");
  });

  it("refuses a redirect to a private address, without fetching it", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(redirect("http://169.254.169.254/latest/"));
    await expect(
      readPage("https://example.com/", { fetch, lookup: publicDns }),
    ).rejects.toThrow("private or local");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("gives up after 5 redirects", async () => {
    const fetch = vi.fn(async () => redirect("https://example.com/loop"));
    await expect(
      readPage("https://example.com/", { fetch, lookup: publicDns }),
    ).rejects.toThrow("more than 5 times");
    expect(fetch).toHaveBeenCalledTimes(6);
  });

  it("reads at most 512 KB of the body", async () => {
    let pulled = 0;
    const chunk = new TextEncoder().encode("a".repeat(64 * 1024));
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += chunk.byteLength;
        controller.enqueue(chunk);
      },
    });
    const fetch = vi.fn(async () =>
      page(body, {
        headers: { "content-type": "text/plain" },
      }),
    );
    const result = await readPage("https://example.com/big.txt", {
      fetch,
      lookup: publicDns,
    });
    // An endless body: the reader stops after 512 KB.
    expect(pulled).toBeLessThanOrEqual(MAX_BYTES + 2 * chunk.byteLength);
    expect(result.text).toHaveLength(MAX_CHARS);
    expect(result.truncated).toBe(true);
  });

  it("caps the text at 8,000 characters", async () => {
    const fetch = vi.fn(async () => page(`<p>${"word ".repeat(5000)}</p>`));
    const result = await readPage("https://example.com/", {
      fetch,
      lookup: publicDns,
    });
    expect(result.text.length).toBe(MAX_CHARS);
    expect(result.truncated).toBe(true);
  });

  it("refuses files that aren't text, and explains error statuses", async () => {
    const pdf = vi.fn(async () =>
      page("%PDF", { headers: { "content-type": "application/pdf" } }),
    );
    await expect(
      readPage("https://example.com/a.pdf", { fetch: pdf, lookup: publicDns }),
    ).rejects.toThrow("application/pdf, not a page of text");

    const gone = vi.fn(async () => page("", { status: 404 }));
    await expect(
      readPage("https://example.com/x", { fetch: gone, lookup: publicDns }),
    ).rejects.toThrow("answered 404");
  });
});

describe("htmlToText", () => {
  it("keeps block boundaries as line breaks and decodes entities", () => {
    expect(
      htmlToText(
        "<ul><li>One</li><li>Two &lt;3&gt;</li></ul><!-- hidden --><p>A&nbsp;&#8364;5 &#x2713;</p>",
      ),
    ).toBe("One\nTwo <3>\nA €5 ✓");
  });
});

describe("searchWeb", () => {
  it("asks Brave with the key in a header and returns the results", async () => {
    const fetch = vi.fn(async () =>
      Response.json({
        web: {
          results: [
            {
              title: "Refund <strong>policy</strong>",
              url: "https://example.com/refunds",
              description: "How refunds work.",
            },
          ],
        },
      }),
    );
    const results = await searchWeb("refund policy", {
      key: "brave-test-key",
      count: 3,
      fetch,
    });

    const [url, init] = fetch.mock.calls[0] as unknown as [URL, RequestInit];
    expect(`${url.origin}${url.pathname}`).toBe(BRAVE_SEARCH_URL);
    expect(url.searchParams.get("q")).toBe("refund policy");
    expect(url.searchParams.get("count")).toBe("3");
    expect(init.headers).toMatchObject({
      accept: "application/json",
      "x-subscription-token": "brave-test-key",
    });
    expect(url.toString()).not.toContain("brave-test-key");
    expect(results).toEqual([
      {
        title: "Refund policy",
        url: "https://example.com/refunds",
        snippet: "How refunds work.",
      },
    ]);
  });

  it("says when Brave rate-limits", async () => {
    const fetch = vi.fn(async () => new Response("", { status: 429 }));
    await expect(searchWeb("x", { key: "k", fetch })).rejects.toThrow(
      "429 (rate limited",
    );
  });
});
