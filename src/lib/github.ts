import { env } from "@/lib/env";
import { connectMcp, remote } from "@/lib/mcp";

export const GITHUB_MCP_URL = "https://api.githubcopilot.com/mcp/";

function parseRepo(value: string | undefined) {
  const [owner, repo, ...rest] = (value ?? "").split("/");
  return owner && repo && rest.length === 0 ? { owner, repo } : undefined;
}

// True only when a token and an owner/name repository are set.
export function githubEnabled(): boolean {
  return Boolean(env.githubToken) && parseRepo(env.githubRepo) !== undefined;
}

export function githubRepo(): { owner: string; repo: string } {
  const parsed = parseRepo(env.githubRepo);
  if (!parsed) throw new Error("Set GITHUB_REPO to owner/name.");
  return parsed;
}

// Connects to GitHub's MCP server, with the issues toolset only.
export function githubConnect() {
  if (!env.githubToken) throw new Error("Set GITHUB_TOKEN.");
  return connectMcp(
    remote(GITHUB_MCP_URL, env.githubToken, { "X-MCP-Toolsets": "issues" }),
  );
}
