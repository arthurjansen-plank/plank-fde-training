import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

const mockEnv = vi.hoisted(() => ({
  env: {} as { githubToken?: string; githubRepo?: string },
}));
vi.mock("@/lib/env", () => mockEnv);

import { githubEnabled, githubRepo } from "@/lib/github";
import { connectMcp, withMcp } from "@/lib/mcp";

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
    expect(mcp.tools.map((t) => t.name).sort()).toEqual(["echo", "fail"]);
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
