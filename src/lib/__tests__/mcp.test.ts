import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

const mockEnv = vi.hoisted(() => ({
  env: {} as { githubToken?: string; githubRepo?: string },
}));
vi.mock("@/lib/env", () => mockEnv);

import {
  GITHUB_MCP_URL,
  githubConnect,
  githubEnabled,
  githubRepo,
} from "@/lib/github";
import { connectMcp, remote, withMcp } from "@/lib/mcp";

async function linked() {
  const server = new McpServer({ name: "test", version: "1.0.0" });
  server.registerTool(
    "echo",
    { inputSchema: { text: z.string() } },
    async ({ text }) => ({
      content: [
        { type: "text" as const, text },
        { type: "text" as const, text: text.toUpperCase() },
      ],
    }),
  );
  server.registerTool("empty", {}, async () => ({
    isError: true,
    content: [{ type: "resource_link" as const, uri: "file:///x", name: "x" }],
  }));
  server.registerTool("fail", {}, async () => ({
    isError: true,
    content: [{ type: "text" as const, text: "boom" }],
  }));
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  return clientSide;
}

describe("MCP client", () => {
  it("lists the tools", async () => {
    const mcp = await connectMcp(await linked());
    expect(mcp.tools.map((t) => t.name).sort()).toEqual([
      "echo",
      "empty",
      "fail",
    ]);
    await mcp.close();
  });

  it("joins the text parts", async () => {
    const mcp = await connectMcp(await linked());
    expect(await mcp.call("echo", { text: "hi" })).toBe("hi\nHI");
    await mcp.close();
  });

  it("throws the server's message", async () => {
    const mcp = await connectMcp(await linked());
    await expect(mcp.call("fail", {})).rejects.toThrow("boom");
    await mcp.close();
  });

  it("names the tool when an error has no text", async () => {
    const mcp = await connectMcp(await linked());
    await expect(mcp.call("empty", {})).rejects.toThrow("Tool empty failed");
    await mcp.close();
  });

  it("closes after a throw", async () => {
    const close = vi.fn(async () => {});
    const mcp = { tools: [], call: vi.fn(), close };
    await expect(
      withMcp(
        async () => mcp,
        async () => {
          throw new Error("inside");
        },
      ),
    ).rejects.toThrow("inside");
    expect(close).toHaveBeenCalledOnce();
  });

  it("returns the value and closes", async () => {
    const close = vi.fn(async () => {});
    const mcp = { tools: [], call: vi.fn(), close };
    expect(
      await withMcp(
        async () => mcp,
        async () => 7,
      ),
    ).toBe(7);
    expect(close).toHaveBeenCalledOnce();
  });
});

describe("the GitHub connection", () => {
  it("is disabled without a token", () => {
    mockEnv.env = { githubRepo: "acme/app" };
    expect(githubEnabled()).toBe(false);
  });

  it("is disabled when the repo is not owner/name", () => {
    mockEnv.env = { githubToken: "t", githubRepo: "acme" };
    expect(githubEnabled()).toBe(false);
    expect(() => githubRepo()).toThrow();
  });

  it("is enabled with both", () => {
    mockEnv.env = { githubToken: "t", githubRepo: "acme/app" };
    expect(githubEnabled()).toBe(true);
    expect(githubRepo()).toEqual({ owner: "acme", repo: "app" });
  });
});

describe("remote", () => {
  function firstRequest(fetchMock: ReturnType<typeof vi.fn>) {
    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    return { url: String(url), headers: new Headers(init.headers) };
  }

  it("sends the bearer token and the extra headers", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);
    try {
      const transport = remote("https://example.com/mcp", "tok", {
        "X-A": "b",
      });
      await transport.start();
      await transport.send({ jsonrpc: "2.0", method: "notifications/ping" });
      const { url, headers } = firstRequest(fetchMock);
      expect(url).toBe("https://example.com/mcp");
      expect(headers.get("authorization")).toBe("Bearer tok");
      expect(headers.get("x-a")).toBe("b");
      await transport.close();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("refuses a URL that is not https", () => {
    expect(() => remote("http://example.com/mcp", "tok")).toThrow("https");
  });

  it("connects GitHub to its URL with the token and the issues toolset", async () => {
    mockEnv.env = { githubToken: "t", githubRepo: "acme/app" };
    expect(GITHUB_MCP_URL).toBe("https://api.githubcopilot.com/mcp/");
    const fetchMock = vi.fn(async () => new Response("no", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    try {
      await expect(githubConnect()).rejects.toThrow();
      const { url, headers } = firstRequest(fetchMock);
      expect(url).toBe(GITHUB_MCP_URL);
      expect(headers.get("authorization")).toBe("Bearer t");
      expect(headers.get("x-mcp-toolsets")).toBe("issues");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("throws without a token", () => {
    mockEnv.env = { githubRepo: "acme/app" };
    expect(() => githubConnect()).toThrow("GITHUB_TOKEN");
  });
});
