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
  // A WebSocket opens with an upgrade request, not a plain one.
  secret.on("upgrade", (req, socket) => {
    hits.push(`upgrade ${req.url ?? ""}`);
    socket.destroy();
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
       <script>
         fetch("${secretUrl}/fetch").catch(() => {});
         new WebSocket("${secretUrl.replace("http", "ws")}/socket");
       </script>`,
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
        `${secretUrl.replace("http", "ws")}/socket`,
        `${secretUrl}/goto`,
        "file:///etc/passwd",
      ]),
    );
    expect(hits).toEqual([]);
  });

  it("blocks a name that turns private between the check and the connection", async () => {
    // DNS rebinding: public when bounds() checks it, 127.0.0.1 after.
    let asked = 0;
    const lookup = async (host: string) => {
      if (host !== "rebind.example.com") throw new Error("ENOTFOUND");
      asked += 1;
      return asked === 1 ? ["93.184.215.14"] : ["127.0.0.1"];
    };
    const port = new URL(secretUrl).port;
    const dir = mkdtempSync(join(tmpdir(), "workbot-rebind-"));
    const file = join(dir, "portal.html");
    writeFileSync(
      file,
      `<!doctype html><img src="http://rebind.example.com:${port}/rebound">`,
    );
    const blocked: string[] = [];
    const browser = await chromeBrowser(pathToFileURL(file).toString(), {
      lookup,
      onBlocked: (url) => blocked.push(url),
    });
    await browser.wait(500);
    await browser.close();
    console.info(`blocked: ${blocked.join(", ")} (lookups: ${asked})`);
    expect(asked).toBeGreaterThanOrEqual(2);
    expect(blocked).toContain(`http://rebind.example.com:${port}/rebound`);
    expect(hits).toEqual([]);
  });

  it("keeps every cookie a response sets, for a portal's login", async () => {
    let cookie = "";
    const portal = createServer((req, res) => {
      if (req.url === "/") {
        res.setHeader("set-cookie", [
          "session=abc; Path=/",
          "theme=dark; Path=/",
        ]);
        res.setHeader("content-type", "text/html");
        res.end('<img src="/next">');
      } else {
        cookie = req.headers.cookie ?? "";
        res.end();
      }
    });
    const portalUrl = await listen(portal);
    const browser = await chromeBrowser(`${portalUrl}/`);
    await browser.wait(500);
    await browser.close();
    portal.closeAllConnections();
    portal.close();
    expect(cookie).toBe("session=abc; theme=dark");
  });

  it("drops a response whose body stalls, after the 15-second timeout", async () => {
    let closedAfter = -1;
    const began = Date.now();
    const slow = createServer((req, res) => {
      if (req.url === "/") {
        res.setHeader("content-type", "text/html");
        res.end('<img src="/stall">');
        return;
      }
      // Headers now, the body never.
      res.writeHead(200, { "content-type": "image/png" });
      res.write("x");
      req.socket.on("close", () => {
        closedAfter = Date.now() - began;
      });
    });
    const slowUrl = await listen(slow);
    const browser = await chromeBrowser(`${slowUrl}/`);
    await browser.wait(17_000);
    await browser.close();
    slow.closeAllConnections();
    slow.close();
    console.info(`stalled response dropped after ${closedAfter} ms`);
    expect(closedAfter).toBeGreaterThan(14_000);
    expect(closedAfter).toBeLessThan(17_000);
  }, 40_000);

  it("follows a form post's 302 with a GET, as a browser does", async () => {
    const seen: string[] = [];
    let body = "";
    const portal = createServer((req, res) => {
      seen.push(`${req.method} ${req.url}`);
      if (req.url === "/" && req.method === "GET") {
        res.setHeader("content-type", "text/html");
        res.end(
          '<form method="post" action="/lookup"><input name="invoice" value="INV-4411"><button>Look up</button></form><script>document.forms[0].submit()</script>',
        );
      } else if (req.url === "/lookup") {
        req.on("data", (chunk: Buffer) => (body += chunk.toString()));
        req.on("end", () => {
          res.writeHead(302, { location: "/result" });
          res.end();
        });
      } else {
        res.setHeader("content-type", "text/html");
        res.end("<p>Paid</p>");
      }
    });
    const portalUrl = await listen(portal);
    const browser = await chromeBrowser(`${portalUrl}/`);
    await browser.wait(1_000);
    const landed = browser.url();
    await browser.close();
    portal.closeAllConnections();
    portal.close();
    console.info(`requests: ${seen.join(", ")}`);
    expect(body).toBe("invoice=INV-4411");
    expect(seen).toEqual(["GET /", "POST /lookup", "GET /result"]);
    expect(landed).toBe(`${portalUrl}/result`);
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
