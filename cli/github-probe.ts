// Probes GitHub's MCP server before any product code: connects, lists the
// tools, reads one page of the repository's issues, then tries a bad token.
//   npm run github:probe
// Needs GITHUB_TOKEN and GITHUB_REPO (owner/name) in .env.local.

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

import { env } from "@/lib/env";

const SERVER = new URL("https://api.githubcopilot.com/mcp/");

async function connect(token: string) {
  const client = new Client({ name: "workbot-probe", version: "1.0.0" });
  const headers = {
    Authorization: `Bearer ${token}`,
    "X-MCP-Toolsets": "issues",
  };
  await client.connect(
    new StreamableHTTPClientTransport(SERVER, { requestInit: { headers } }),
  );
  return client;
}

async function timed<T>(label: string, fn: () => Promise<T>) {
  const start = performance.now();
  const value = await fn();
  console.log(`${label}: ${((performance.now() - start) / 1000).toFixed(1)} s`);
  return value;
}

async function main() {
  const [owner, repo] = (env.githubRepo ?? "").split("/");
  if (!env.githubToken || !owner || !repo) {
    throw new Error(
      "Set GITHUB_TOKEN and GITHUB_REPO (owner/name) in .env.local.",
    );
  }

  const client = await timed("connect", () => connect(env.githubToken ?? ""));
  const { tools } = await timed("list tools", () => client.listTools());
  console.log(tools.map((tool) => tool.name).join(", "));
  const page = await timed("list_issues, 1 page of 100", () =>
    client.callTool({
      name: "list_issues",
      arguments: { owner, repo, perPage: 100 },
    }),
  );
  console.log(JSON.stringify(page.content).slice(0, 600));
  await client.close();

  await connect(`ghp_${"0".repeat(36)}`).then(
    (bad) =>
      bad.close().then(() => console.log("bad token: connected (unexpected)")),
    (error: Error) => console.log(`bad token: ${error.message}`),
  );
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
