import {
  type BrowserContext,
  chromium,
  type Page,
  type Route,
} from "playwright-core";

import { lookup as dnsLookup } from "node:dns/promises";
import { isIP, type LookupFunction } from "node:net";

import {
  checkUrl,
  guardedFetch,
  httpFetch,
  type Lookup,
  WebError,
} from "@/lib/web";

// A browser an agent can drive, kept in bounds. A page is untrusted input: it
// can link, redirect or script its way to http://127.0.0.1, the router at
// 192.168.1.1 or the cloud metadata service, all of which this machine can
// reach and the internet can't. So every request the browser makes goes
// through bounds(start): the start site, and public addresses, nothing else.

export const VIEWPORT = { width: 1024, height: 768 } as const;

export const KEYS = ["Enter", "Escape", "Tab"] as const;
export type Key = (typeof KEYS)[number];

// What an agent can do with a browser: 9 methods, nothing more.
export interface Browser {
  goto(url: string): Promise<void>;
  // A PNG of the viewport.
  screenshot(): Promise<Uint8Array>;
  click(x: number, y: number): Promise<void>;
  type(text: string): Promise<void>;
  press(key: Key): Promise<void>;
  // Scrolls by dy pixels: positive is down.
  scroll(dy: number): Promise<void>;
  wait(ms: number): Promise<void>;
  url(): string;
  close(): Promise<void>;
}

export class BrowserError extends Error {}

// Schemes a page uses for its own content, never the network.
const INTERNAL = new Set(["about:", "data:", "blob:"]);

// Whether the browser may load `url`, starting from `start`:
//   - the start site (its origin; for a file, that one file);
//   - any http(s) page on a public address (checkUrl, as read_url uses);
//   - about:, data: and blob:, which never leave the page.
// Everything else is refused: other files, private and local addresses,
// names that resolve to them, and every other scheme.
export function bounds(start: string, lookup?: Lookup) {
  const home = new URL(start);
  return async (raw: string): Promise<boolean> => {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      return false;
    }
    if (INTERNAL.has(url.protocol)) return true;
    // A user name or password in the address would be sent to the site:
    // refused everywhere, the start site included (its origin hides them).
    if (url.username || url.password) return false;
    if (url.protocol === "file:") {
      return home.protocol === "file:" && url.pathname === home.pathname;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    if (home.protocol !== "file:" && url.origin === home.origin) return true;
    try {
      await checkUrl(url.toString(), lookup);
      return true;
    } catch (error) {
      if (error instanceof WebError) return false;
      throw error;
    }
  };
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

// A response the browser gets, at most: a page's largest script or image.
export const MAX_RESPONSE_BYTES = 20 * 1024 * 1024;

// Headers that describe one connection, not the request or the response.
const HOP_BY_HOP = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "content-length",
  "content-encoding",
]);

const resolveAll: Lookup = async (host) =>
  (await dnsLookup(host, { all: true })).map((entry) => entry.address);

// A lookup that answers one name with the addresses it had at launch: the
// start site may be private (a portal on the office network), so it can't
// go through guardedLookup, but it can't be re-pointed either.
function pinnedLookup(host: string, addresses: string[]): LookupFunction {
  return (hostname, options, callback) => {
    if (hostname !== host || addresses.length === 0) {
      callback(
        Object.assign(new WebError(`${hostname} is not the start site.`), {
          code: "ENOTFOUND",
        }),
        "",
        4,
      );
      return;
    }
    const entries = addresses.map((address) => ({
      address,
      family: isIP(address),
    }));
    if (options.all) callback(null, entries);
    else callback(null, entries[0].address, entries[0].family);
  };
}

// The body, up to `max` bytes, before `signal` fires: a server that sends
// its headers and then stalls can't hold the agent past the timeout.
async function readBytes(
  response: Response,
  max: number,
  signal: AbortSignal,
): Promise<Buffer> {
  if (!response.body) return Buffer.alloc(0);
  const reader = response.body.getReader();
  const stop = () => void reader.cancel().catch(() => {});
  if (signal.aborted) stop();
  signal.addEventListener("abort", stop, { once: true });
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw new WebError(`The response is over ${max} bytes.`);
    }
    chunks.push(value);
  }
  signal.removeEventListener("abort", stop);
  if (signal.aborted) {
    throw new WebError("The response took more than 15 seconds.");
  }
  return Buffer.concat(chunks);
}

export type ChromeOptions = {
  // Each request bounds() refused, as it happens.
  onBlocked?: (url: string) => void;
  lookup?: Lookup;
  // false shows the window, to watch a run.
  headless?: boolean;
};

// The Chrome installed on this machine (no browser download), through
// Playwright, opened at `start`: headless, 1024 × 768, service workers
// blocked (they could fetch outside route()), dialogs dismissed, downloads
// refused, and every request checked by bounds(start).
export async function chromeBrowser(
  start: string,
  options: ChromeOptions = {},
): Promise<Browser> {
  const allowed = bounds(start, options.lookup);
  const home = new URL(start);
  // The start site's addresses, resolved once: its requests connect to them.
  const homeHost = home.hostname.replace(/^\[|\]$/g, "");
  const homeFetch = /^https?:$/.test(home.protocol)
    ? httpFetch(
        pinnedLookup(
          homeHost,
          isIP(homeHost)
            ? [homeHost]
            : await (options.lookup ?? resolveAll)(homeHost).catch(() => []),
        ),
      )
    : undefined;
  const publicFetch = guardedFetch(options.lookup);

  // Chrome would resolve a name again when it connects, after bounds()
  // judged it (DNS rebinding), and route() doesn't see the redirects it
  // follows. So every http(s) request is sent from here: the start site to
  // its pinned addresses, the rest through guardedLookup, which judges the
  // address connected to. A redirect's target is checked before Chrome gets
  // it; its next hop comes back through route().
  const send = async (route: Route, url: string) => {
    const request = route.request();
    const target = new URL(url);
    const fetcher =
      homeFetch && target.origin === home.origin ? homeFetch : publicFetch;
    try {
      const headers = Object.fromEntries(
        Object.entries(await request.allHeaders()).filter(
          ([name]) => !HOP_BY_HOP.has(name) && !name.startsWith(":"),
        ),
      );
      const posted = request.postDataBuffer();
      // One timeout for the whole response: headers and body.
      const timeout = AbortSignal.timeout(15_000);
      const response = await fetcher(target, {
        method: request.method(),
        headers,
        body: posted ? new Uint8Array(posted) : undefined,
        signal: timeout,
      });
      const location = response.headers.get("location");
      if (response.status >= 300 && response.status < 400 && location) {
        const next = new URL(location, url).toString();
        if (!(await allowed(next))) {
          await response.body?.cancel();
          options.onBlocked?.(next);
          return route.abort("blockedbyclient");
        }
      }
      const responseHeaders: Record<string, string> = {};
      response.headers.forEach((value, name) => {
        if (!HOP_BY_HOP.has(name) && name !== "set-cookie") {
          responseHeaders[name] = value;
        }
      });
      const cookies = response.headers.getSetCookie();
      if (cookies.length > 0)
        responseHeaders["set-cookie"] = cookies.join("\n");
      return route.fulfill({
        status: response.status,
        headers: responseHeaders,
        body: await readBytes(response, MAX_RESPONSE_BYTES, timeout),
      });
    } catch (error) {
      if (error instanceof WebError && /private or local/.test(error.message)) {
        options.onBlocked?.(url);
        return route.abort("blockedbyclient");
      }
      return route.abort("failed");
    }
  };

  const browser = await chromium.launch({
    channel: "chrome",
    headless: options.headless ?? true,
  });
  let context: BrowserContext;
  let page: Page;
  try {
    context = await browser.newContext({
      viewport: VIEWPORT,
      serviceWorkers: "block",
      acceptDownloads: false,
    });
    await context.route("**/*", async (route) => {
      const url = route.request().url();
      if (!(await allowed(url))) {
        options.onBlocked?.(url);
        return route.abort("blockedbyclient");
      }
      if (!/^https?:/.test(url)) return route.continue();
      return send(route, url);
    });
    // route() doesn't see WebSockets, and a page could open one to
    // ws://127.0.0.1. An agent on a portal has no use for them: every one is
    // closed before it connects.
    await context.routeWebSocket(/.*/, (socket) => {
      options.onBlocked?.(socket.url());
      void socket.close({ code: 1008, reason: "Blocked by WorkBot" });
    });
    page = await context.newPage();
    // One tab: a popup is closed, and the agent stays on its page. Set after
    // newPage(), whose own tab fires this event too.
    context.on("page", (opened) => {
      if (opened !== page) void opened.close();
    });
    page.on("dialog", (dialog) => void dialog.dismiss().catch(() => {}));
  } catch (error) {
    await browser.close();
    throw error;
  }

  // After an action, the page's images and scripts, for 5 seconds at most:
  // a page with a request that never ends must not stall the agent.
  const settle = () =>
    page.waitForLoadState("load", { timeout: 5_000 }).catch(() => {});

  const goto = async (url: string) => {
    // route() doesn't see file: URLs, so a navigation is checked here too.
    if (!(await allowed(url))) {
      options.onBlocked?.(url);
      throw new BrowserError(
        `${url} is outside this browser's bounds: only the start site and public web pages can be opened.`,
      );
    }
    try {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 15_000 });
      await settle();
    } catch (error) {
      throw new BrowserError(
        `${url} did not load: ${error instanceof Error ? error.message.split("\n")[0] : error}`,
      );
    }
  };

  await goto(start);

  return {
    goto,
    screenshot: async () => page.screenshot({ type: "png" }),
    click: async (x, y) => {
      await page.mouse.click(x, y);
      await settle();
    },
    type: async (text) => page.keyboard.type(text),
    press: async (key) => {
      await page.keyboard.press(key);
      await settle();
    },
    scroll: async (dy) => {
      await page.mouse.move(VIEWPORT.width / 2, VIEWPORT.height / 2);
      await page.mouse.wheel(0, dy);
      // The wheel scrolls smoothly: a screenshot right away catches it
      // halfway, with part of the page not yet drawn.
      await wait(400);
    },
    wait,
    url: () => page.url(),
    close: async () => browser.close(),
  };
}
