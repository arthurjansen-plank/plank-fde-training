// Serves the PostHog MCP server (src/mcp/posthog.ts) on stdio, for Claude
// Code. .mcp.json starts it with:
//
//   npx tsx --env-file-if-exists=.env.local mcp/posthog.ts
//
// It reads POSTHOG_PROJECT_ID and POSTHOG_PERSONAL_KEY from .env.local. The
// personal key goes only into the Authorization header of PostHog's API: it
// is never printed, and never reaches the app.
//
// stdout carries the MCP messages, so this file writes only to stderr.

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { config } from "@/lib/config";
import { posthogApi, posthogServer } from "@/mcp/posthog";

if (!config.posthogApi) {
  console.error(
    "The PostHog MCP server needs POSTHOG_PROJECT_ID and POSTHOG_PERSONAL_KEY in .env.local (see .env.example).",
  );
  process.exit(1);
}

// tsx runs this file as CommonJS (package.json has no "type": "module"),
// which has no top-level await, hence main().
async function main(settings: NonNullable<typeof config.posthogApi>) {
  await posthogServer(posthogApi(settings)).connect(new StdioServerTransport());
  console.error("WorkBot PostHog MCP server ready (read-only).");
  // Claude Code closes stdin when it stops the server.
  process.stdin.on("close", () => process.exit(0));
}

main(config.posthogApi).catch((error: unknown) => {
  console.error("The PostHog MCP server failed to start:", error);
  process.exit(1);
});
