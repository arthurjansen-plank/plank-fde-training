import { describe, expect, it } from "vitest";

import { bounds } from "@/lib/browser-agent";

// bounds() decides every request the browser makes. No browser here: a fake
// DNS, so names resolve without the network.

const PORTAL = "https://portal.vendor.example/invoices";
const FILE_PORTAL =
  "file:///Users/me/workbot/src/lib/fixtures/legacy-portal.html";

const lookup = async (host: string) => {
  const table: Record<string, string[]> = {
    "portal.vendor.example": ["93.184.215.14"],
    "cdn.example.net": ["151.101.1.1"],
    "rebind.example.com": ["10.0.0.7"],
  };
  const addresses = table[host];
  if (!addresses) throw new Error("ENOTFOUND");
  return addresses;
};

describe("bounds from a portal address", () => {
  const allowed = bounds(PORTAL, lookup);

  it.each([
    ["the start page", PORTAL],
    [
      "another page of the start site",
      "https://portal.vendor.example/login?next=/",
    ],
    ["a public CDN", "https://cdn.example.net/app.js"],
    ["about:blank", "about:blank"],
    ["an inline image", "data:image/png;base64,iVBORw0KGgo="],
  ])("allows %s", async (_, url) => {
    expect(await allowed(url)).toBe(true);
  });

  it.each([
    ["loopback", "http://127.0.0.1:3000/api/health"],
    ["localhost", "http://localhost:5432/"],
    ["the router", "http://192.168.1.1/admin"],
    ["the cloud metadata service", "http://169.254.169.254/latest/meta-data/"],
    ["IPv6 loopback", "http://[::1]/"],
    [
      "a name that resolves to a private address",
      "https://rebind.example.com/",
    ],
    ["a name that doesn't resolve", "https://nowhere.invalid/"],
    ["a local file", "file:///etc/passwd"],
    ["a websocket", "ws://127.0.0.1:9222/devtools"],
    ["chrome's own pages", "chrome://settings"],
    ["garbage", "not a url"],
    ["a public page with a password in it", "https://user:pw@cdn.example.net/"],
    [
      "the start site with a password in it",
      "https://user:pw@portal.vendor.example/invoices",
    ],
  ])("refuses %s", async (_, url) => {
    expect(await allowed(url)).toBe(false);
  });
});

describe("bounds from a local file", () => {
  const allowed = bounds(FILE_PORTAL, lookup);

  it("allows that one file and public pages", async () => {
    expect(await allowed(FILE_PORTAL)).toBe(true);
    expect(await allowed(`${FILE_PORTAL}#results`)).toBe(true);
    expect(await allowed("https://cdn.example.net/app.js")).toBe(true);
  });

  it("refuses any other file, and private addresses", async () => {
    expect(await allowed("file:///etc/passwd")).toBe(false);
    expect(
      await allowed("file:///Users/me/workbot/src/lib/fixtures/other.html"),
    ).toBe(false);
    expect(await allowed("http://127.0.0.1:3000/")).toBe(false);
  });
});

describe("bounds from a private address", () => {
  // A portal on the office network: its own origin is the start site, but
  // the rest of the private network stays out.
  const allowed = bounds("http://10.0.0.20:8080/portal", lookup);

  it("allows the start site, and nothing else private", async () => {
    expect(await allowed("http://10.0.0.20:8080/portal/invoice/4411")).toBe(
      true,
    );
    expect(await allowed("http://10.0.0.20:9090/")).toBe(false);
    expect(await allowed("http://10.0.0.21:8080/portal")).toBe(false);
    expect(await allowed("http://127.0.0.1/")).toBe(false);
  });
});
