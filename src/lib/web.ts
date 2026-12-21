import { lookup } from "node:dns/promises";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { Readable } from "node:stream";

import { z } from "zod";

// The web, for WorkBot's tools: readPage turns a URL into text, searchWeb
// asks Brave Search. A model chooses the URL, so readPage must never reach
// what only this machine can: localhost, the private network, or the cloud
// metadata service at 169.254.169.254, which hands out credentials.

export class WebError extends Error {}

export const MAX_BYTES = 512 * 1024;
export const MAX_CHARS = 8000;
export const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 10_000;

// IPv4 addresses that aren't the public internet.
const BLOCKED = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8], // "this network"
  ["10.0.0.0", 8], // private
  ["100.64.0.0", 10], // shared (carrier-grade NAT)
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local: cloud metadata services
  ["172.16.0.0", 12], // private
  ["192.0.0.0", 24], // protocol assignments
  ["192.0.2.0", 24], // documentation (TEST-NET-1)
  ["192.88.99.0", 24], // former 6to4 relay
  ["192.168.0.0", 16], // private
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // documentation (TEST-NET-2)
  ["203.0.113.0", 24], // documentation (TEST-NET-3)
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved, and broadcast
] as const) {
  BLOCKED.addSubnet(network, prefix, "ipv4");
}
// IPv6 is an allowlist: only global unicast (2000::/3) counts as public, so
// loopback, link-local, unique-local, NAT64, IPv4-mapped (::ffff:7f00:1, in
// any spelling), IPv4-compatible and any range not yet thought of are out. Inside it, these special ranges are out too.
const GLOBAL_V6 = new BlockList();
GLOBAL_V6.addSubnet("2000::", 3, "ipv6");
const SPECIAL_V6 = new BlockList();
for (const [network, prefix] of [
  ["2001::", 23], // IETF protocol assignments: Teredo, benchmarking, ORCHID
  ["2001:db8::", 32], // documentation
  ["2002::", 16], // 6to4, which embeds an IPv4 address
  ["3fff::", 20], // documentation
] as const) {
  SPECIAL_V6.addSubnet(network, prefix, "ipv6");
}

export function isPublicAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 0) return false;
  if (version === 4) return !BLOCKED.check(address, "ipv4");
  return GLOBAL_V6.check(address, "ipv6") && !SPECIAL_V6.check(address, "ipv6");
}

export type Lookup = (hostname: string) => Promise<string[]>;

const dnsLookup: Lookup = async (hostname) =>
  (await lookup(hostname, { all: true })).map((entry) => entry.address);

// Throws unless the URL is http(s) on a public address. A name is resolved,
// and every address it resolves to must be public.
export async function checkUrl(
  raw: string,
  resolve: Lookup = dnsLookup,
): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new WebError(`"${raw}" is not a valid URL. Give a full http(s) URL.`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new WebError(
      `Only http and https URLs can be read, not ${url.protocol}`,
    );
  }
  if (url.username || url.password) {
    throw new WebError("URLs with a user name or password can't be read.");
  }

  // new URL() writes IPv6 in brackets and any IPv4 spelling (2130706433,
  // 0x7f.1) as a plain dotted address.
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const refused = () =>
    new WebError(
      `${url.hostname} is a private or local address; only public web pages can be read.`,
    );
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".internal") ||
    host.endsWith(".local")
  ) {
    throw refused();
  }

  // An IP in the URL isn't looked up when the socket connects: it is judged
  // here, once, and can't change.
  const addresses = isIP(host) ? [host] : await resolveAll(host, resolve);
  if (addresses.length === 0 || !addresses.every(isPublicAddress)) {
    throw refused();
  }
  return url;
}

async function resolveAll(host: string, resolve: Lookup): Promise<string[]> {
  try {
    return await resolve(host);
  } catch {
    throw new WebError(
      `${host} could not be found. Check the address, or search for the page instead.`,
    );
  }
}

// A DNS lookup for node:http that refuses to connect to a non-public
// address. checkUrl() looks the name up first, for a clear error; this one
// runs when the socket connects, so a name that changes its answer in
// between (DNS rebinding) still can't reach the private network.
export function guardedLookup(resolve: Lookup = dnsLookup): LookupFunction {
  return (hostname, options, callback) => {
    resolve(hostname).then(
      (addresses) => {
        const blocked = addresses.find((a) => !isPublicAddress(a));
        if (addresses.length === 0 || blocked) {
          const error = Object.assign(
            new WebError(
              `${hostname} resolved to ${blocked ?? "nothing"}, a private or local address; only public web pages can be read.`,
            ),
            { code: "ENOTFOUND" },
          );
          callback(error, "", 4);
          return;
        }
        const entries = addresses.map((address) => ({
          address,
          family: isIP(address),
        }));
        if (options.all) callback(null, entries);
        else callback(null, entries[0].address, entries[0].family);
      },
      (error: NodeJS.ErrnoException) => callback(error, "", 4),
    );
  };
}

const NULL_BODY = new Set([101, 204, 205, 304]);

// fetch() on node:http(s), connecting through `lookup`: the address a name
// resolves to is judged when the socket connects, not before. No redirects
// (the caller follows them) and no compression (identity), so a byte cap
// counts what arrives. A body is sent as is (the browser's form posts).
export function httpFetch(lookup: LookupFunction): typeof fetch {
  return (input, init = {}) =>
    new Promise<Response>((done, fail) => {
      const url = new URL(input instanceof Request ? input.url : input);
      const send = url.protocol === "https:" ? httpsRequest : httpRequest;
      const headers = Object.fromEntries(new Headers(init.headers));
      const outgoing = send(
        url,
        {
          method: init.method ?? "GET",
          headers: { ...headers, "accept-encoding": "identity" },
          lookup,
          signal: init.signal ?? undefined,
        },
        (incoming) => {
          const responseHeaders = new Headers();
          for (const [name, value] of Object.entries(incoming.headers)) {
            if (value === undefined) continue;
            for (const one of [value].flat()) responseHeaders.append(name, one);
          }
          const status = incoming.statusCode ?? 502;
          const body = NULL_BODY.has(status)
            ? null
            : (Readable.toWeb(incoming) as ReadableStream<Uint8Array>);
          if (!body) incoming.resume();
          done(new Response(body, { status, headers: responseHeaders }));
        },
      );
      outgoing.on("error", (error) =>
        fail(
          error instanceof WebError
            ? error
            : new WebError(`${url.host}: ${error.message}`),
        ),
      );
      if (typeof init.body === "string" || init.body instanceof Uint8Array) {
        outgoing.write(init.body);
      }
      outgoing.end();
    });
}

// fetch() for readPage: httpFetch with guardedLookup, so the address checked
// is the address connected to, and only a public one.
export function guardedFetch(resolve: Lookup = dnsLookup): typeof fetch {
  return httpFetch(guardedLookup(resolve));
}

export type WebOptions = {
  fetch?: typeof fetch;
  lookup?: Lookup;
  // Aborts the request early (an agent's time limit), on top of the timeout.
  signal?: AbortSignal;
};

// The request's own timeout, and the caller's signal when there is one.
function timeoutAnd(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  return signal ? AbortSignal.any([timeout, signal]) : timeout;
}

const READABLE = /^(text\/(html|plain)|application\/(xhtml\+xml|json))\b/i;

export type FetchedPage = {
  // The address the page was finally read from, after any redirects.
  url: string;
  type: string;
  body: string;
};

// Fetches a public page: at most MAX_BYTES read, redirects followed by hand
// so every hop is checked, and only text, HTML or JSON accepted. readPage
// and the scraper both read through it.
export async function fetchPage(
  raw: string,
  options: WebOptions & { userAgent?: string } = {},
): Promise<FetchedPage> {
  const send = options.fetch ?? guardedFetch(options.lookup);
  let url = await checkUrl(raw, options.lookup);

  for (let hop = 0; ; hop += 1) {
    const response = await send(url, {
      redirect: "manual",
      signal: timeoutAnd(options.signal),
      headers: {
        "user-agent": options.userAgent ?? "WorkBot/1.0 (+read_url tool)",
      },
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location) {
        throw new WebError(`${url} redirected without saying where.`);
      }
      if (hop >= MAX_REDIRECTS) {
        throw new WebError(
          `${raw} redirected more than ${MAX_REDIRECTS} times.`,
        );
      }
      url = await checkUrl(new URL(location, url).toString(), options.lookup);
      continue;
    }

    if (!response.ok) {
      await response.body?.cancel();
      throw new WebError(
        `${url} answered ${response.status}. The page may be gone or need a login; try another source.`,
      );
    }
    const type = response.headers.get("content-type") ?? "text/html";
    if (!READABLE.test(type)) {
      await response.body?.cancel();
      throw new WebError(
        `${url} is ${type.split(";")[0]}, not a page of text, so it can't be read.`,
      );
    }
    return {
      url: url.toString(),
      type,
      body: await readCapped(response, MAX_BYTES),
    };
  }
}

// A public page as text: at most MAX_CHARS returned.
export async function readPage(
  raw: string,
  options: WebOptions = {},
): Promise<{ url: string; title: string; text: string; truncated: boolean }> {
  const { url, type, body } = await fetchPage(raw, options);
  const isHtml = /html/i.test(type);
  const extracted = isHtml ? htmlToText(body) : body.trim();
  const truncated = extracted.length > MAX_CHARS;
  return {
    url,
    title: isHtml ? titleOf(body) : "",
    text: truncated ? extracted.slice(0, MAX_CHARS) : extracted,
    truncated,
  };
}

// Reads the body up to maxBytes, then stops downloading.
export async function readCapped(
  response: Response,
  maxBytes: number,
): Promise<string> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < maxBytes) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value.subarray(0, maxBytes - size));
    size += Math.min(value.byteLength, maxBytes - size);
  }
  await reader.cancel();
  return new TextDecoder().decode(Buffer.concat(chunks));
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decodeEntities(text: string): string {
  return text.replace(
    /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
    (match, code: string) => {
      if (code[0] === "#") {
        const point =
          code[1].toLowerCase() === "x"
            ? parseInt(code.slice(2), 16)
            : parseInt(code.slice(1), 10);
        // A surrogate alone isn't text; HTML reads it as U+FFFD.
        if (point >= 0xd800 && point <= 0xdfff) return "\uFFFD";
        return point > 0 && point <= 0x10ffff
          ? String.fromCodePoint(point)
          : "";
      }
      return ENTITIES[code.toLowerCase()] ?? match;
    },
  );
}

const BLOCKS =
  "address|article|aside|blockquote|br|dd|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|table|td|th|tr|ul";

// Plain text from HTML: scripts, styles and tags dropped, block boundaries
// kept as line breaks, whitespace tidied.
export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(
        /<(script|style|noscript|template|svg|head)\b[\s\S]*?<\/\1\s*>/gi,
        "",
      )
      .replace(new RegExp(`<\\/?(${BLOCKS})\\b[^>]*>`, "gi"), "\n")
      .replace(/<[^>]*>/g, ""),
  )
    .replace(/[ \t\f\v\r ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

export function titleOf(html: string): string {
  const match = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return match ? decodeEntities(match[1]).replace(/\s+/g, " ").trim() : "";
}

export const BRAVE_SEARCH_URL =
  "https://api.search.brave.com/res/v1/web/search";

const BraveResponse = z.object({
  web: z
    .object({
      results: z.array(
        z.object({
          title: z.string(),
          url: z.string(),
          description: z.string().optional(),
        }),
      ),
    })
    .optional(),
});

export type SearchResult = { title: string; url: string; snippet: string };

// Asks Brave Search; returns up to `count` results.
export async function searchWeb(
  queryText: string,
  options: {
    key: string;
    count?: number;
    fetch?: typeof fetch;
    signal?: AbortSignal;
  },
): Promise<SearchResult[]> {
  const url = new URL(BRAVE_SEARCH_URL);
  url.searchParams.set("q", queryText);
  url.searchParams.set("count", String(options.count ?? 5));
  const response = await (options.fetch ?? fetch)(url, {
    headers: {
      accept: "application/json",
      "x-subscription-token": options.key,
    },
    signal: timeoutAnd(options.signal),
  });
  if (!response.ok) {
    throw new WebError(
      `Brave Search answered ${response.status}${response.status === 429 ? " (rate limited; wait and try again)" : ""}.`,
    );
  }
  const data = BraveResponse.parse(await response.json());
  return (data.web?.results ?? []).map((result) => ({
    title: htmlToText(result.title),
    url: result.url,
    snippet: htmlToText(result.description ?? ""),
  }));
}
