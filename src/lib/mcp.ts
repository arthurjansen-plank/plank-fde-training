import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";

export type McpTool = Awaited<ReturnType<Client["listTools"]>>["tools"][number];

export type Mcp = {
  tools: McpTool[];
  call: (name: string, args?: Record<string, unknown>) => Promise<string>;
  close: () => Promise<void>;
};

type Part = { type: string; text?: string };

function textOf(content: unknown): string {
  const parts = Array.isArray(content) ? (content as Part[]) : [];
  return parts
    .filter((part) => part.type === "text" && typeof part.text === "string")
    .map((part) => part.text)
    .join("\n");
}

// Connects an SDK client over the transport and lists the server's tools.
export async function connectMcp(transport: Transport): Promise<Mcp> {
  const client = new Client({ name: "workbot", version: "1.0.0" });
  await client.connect(transport);
  try {
    const { tools } = await client.listTools();
    return {
      tools,
      async call(name, args = {}) {
        const result = await client.callTool({ name, arguments: args });
        const text = textOf(result.content);
        if (result.isError) throw new Error(text);
        return text;
      },
      close: () => client.close(),
    };
  } catch (error) {
    await client.close().catch(() => undefined);
    throw error;
  }
}

// A remote server over streamable HTTP, with a bearer token on every request.
export function remote(
  url: string,
  token: string,
  headers: Record<string, string> = {},
) {
  return new StreamableHTTPClientTransport(new URL(url), {
    requestInit: { headers: { Authorization: `Bearer ${token}`, ...headers } },
  });
}

// Opens a connection, runs fn, and closes it even when fn throws.
export async function withMcp<T>(
  connect: () => Promise<Mcp>,
  fn: (mcp: Mcp) => Promise<T>,
): Promise<T> {
  const mcp = await connect();
  try {
    return await fn(mcp);
  } finally {
    await mcp.close();
  }
}
