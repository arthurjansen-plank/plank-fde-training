import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Markdown } from "@/components/markdown";

// Policies are Markdown files rendered into the page. Whoever edits one must
// not be able to run script in a reader's browser or send them off-site
// looking like an in-app link. Each payload is a known XSS trick.

const render = (source: string) =>
  renderToStaticMarkup(<Markdown>{source}</Markdown>);

// Every href and src the page would follow.
const urls = (markup: string) =>
  [...markup.matchAll(/\b(?:href|src)="([^"]*)"/g)].map((m) =>
    m[1].replaceAll("&amp;", "&"),
  );

const DANGEROUS_SCHEME = /^\s*(javascript|vbscript|data|file):/i;

describe("Markdown, against XSS", () => {
  it.each([
    ["a script tag", "<script>alert(1)</script>"],
    ["an inline handler", '<img src="x" onerror="alert(1)">'],
    ["an iframe", '<iframe src="https://evil.example"></iframe>'],
    ["a style tag", "<style>body{display:none}</style>"],
    ["an svg with onload", '<svg onload="alert(1)"></svg>'],
  ])("renders %s as nothing executable", (_name, payload) => {
    const markup = render(`Hello\n\n${payload}\n\nBye`);
    expect(markup).not.toMatch(/<(script|iframe|style|svg|img)\b/i);
    // An on...= inside a tag would run; escaped as text, it only shows.
    expect(markup).not.toMatch(/<[a-z][^>]*\son[a-z]+=/i);
    expect(markup).toContain("Hello");
  });

  it.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "javascript&#58;alert(1)",
    "&#x6A;avascript:alert(1)",
    "vbscript:msgbox(1)",
    "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
    "file:///etc/passwd",
  ])("drops the dangerous link %s", (url) => {
    for (const source of [`[click](${url})`, `![img](${url})`, `<${url}>`]) {
      for (const found of urls(render(source))) {
        expect(found, source).not.toMatch(DANGEROUS_SCHEME);
      }
    }
  });

  it.each([
    "//evil.example/login",
    "/\\evil.example/login",
    "\\\\evil.example/login",
    "/%2F%2Fevil.example",
    "/\t/evil.example",
    "https://evil.example",
  ])("never shows %s as an in-app link if it leaves the site", (href) => {
    const site = "https://workbot.test";
    const markup = render(`[home](${href})`);
    const tag = markup.match(/<a [^>]*>/)?.[0];
    if (!tag) return; // dropped entirely: safe
    const url = tag.match(/href="([^"]*)"/)![1].replaceAll("&amp;", "&");
    const leaves = new URL(url, site).origin !== site;
    // In-app links are the ones without rel="noreferrer".
    if (leaves) expect(tag, url).toContain('rel="noreferrer"');
  });

  it("never loads an image from a reply", () => {
    const markup = render("![chart](https://example.com/chart.png)");
    expect(markup).not.toContain("<img");
    expect(markup).toContain('href="https://example.com/chart.png"');
    expect(markup).toContain('rel="noreferrer"');
    expect(markup).toContain(">chart</a>");
  });

  it('labels an image without alt text "image"', () => {
    const markup = render("![](https://example.com/chart.png)");
    expect(markup).not.toContain("<img");
    expect(markup).toContain(">image</a>");
  });

  it("keeps one link around a linked image, not two nested ones", () => {
    const markup = render(
      "[![chart](https://example.com/chart.png)](https://example.com/report)",
    );
    expect(markup).not.toContain("<img");
    expect(urls(markup)).toEqual(["https://example.com/report"]);
    expect(markup).toContain(">chart</a>");
  });

  it("keeps real links working: in-app paths and https", () => {
    const markup = render(
      "[travel](/policies/travel) and [docs](https://nextjs.org)",
    );
    expect(urls(markup)).toEqual(["/policies/travel", "https://nextjs.org"]);
  });
});
