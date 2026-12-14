import { mkdtempSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { BrowserError, chromeBrowser } from "@/lib/browser-agent";

// The real Chrome on this machine, through Playwright: run with
// npm run test:live, never npm test. A server on 127.0.0.1 stands for what
// only this machine can reach; it counts every request that gets to it.

let secret: Server;
let secretUrl: string;
const hits: string[] = [];

let start: Server;
let startUrl: string;

function listen(server: Server): Promise<string> {
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () =>
      resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`),
    ),
  );
}

beforeAll(async () => {
  secret = createServer((req, res) => {
    hits.push(req.url ?? "");
    res.end("secret");
  });
  secretUrl = await listen(secret);
  // A start site on this machine (allowed: it is the start) that redirects
  // to the secret server on another port (not allowed).
  start = createServer((_, res) => {
    res.writeHead(302, {
      location: secretUrl.replace("127.0.0.1", "localhost") + "/redirected",
    });
    res.end();
  });
  startUrl = await listen(start);
});

afterAll(() => {
  // Playwright keeps its connections alive: close them, or close() waits.
  for (const server of [secret, start]) {
    server.closeAllConnections();
    server.close();
  }
});

describe("chromeBrowser() keeps the real browser in bounds", () => {
  it("blocks a page's requests to 127.0.0.1, and a goto there", async () => {
    const dir = mkdtempSync(join(tmpdir(), "workbot-bounds-"));
    const file = join(dir, "portal.html");
    writeFileSync(
      file,
      `<!doctype html><title>Portal</title><h1>Portal</h1>
       <img src="${secretUrl}/img">
       <script>fetch("${secretUrl}/fetch").catch(() => {})</script>`,
    );
    const blocked: string[] = [];
    const browser = await chromeBrowser(pathToFileURL(file).toString(), {
      onBlocked: (url) => blocked.push(url),
    });
    try {
      await browser.wait(500);
      const png = await browser.screenshot();
      expect(png.subarray(1, 4).toString()).toBe("PNG");

      await expect(browser.goto(`${secretUrl}/goto`)).rejects.toThrow(
        BrowserError,
      );
      await expect(browser.goto("file:///etc/passwd")).rejects.toThrow(
        /outside this browser's bounds/,
      );
      expect(browser.url()).toContain("portal.html");
    } finally {
      await browser.close();
    }
    console.info(`blocked: ${blocked.join(", ")}`);
    expect(blocked).toEqual(
      expect.arrayContaining([
        `${secretUrl}/img`,
        `${secretUrl}/fetch`,
        `${secretUrl}/goto`,
        "file:///etc/passwd",
      ]),
    );
    expect(hits).toEqual([]);
  });

  it("blocks a redirect from the start site to another local address", async () => {
    const blocked: string[] = [];
    // Opening the start page follows its redirect, which must be refused.
    const opened = chromeBrowser(startUrl, {
      onBlocked: (url) => blocked.push(url),
    });
    await expect(opened).rejects.toThrow(BrowserError);
    console.info(`blocked: ${blocked.join(", ")}`);
    expect(blocked.some((url) => url.includes("/redirected"))).toBe(true);
    expect(hits).toEqual([]);
  });
});
