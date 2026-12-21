import { config } from "@/lib/config";

// Reads the project's deployments from the Vercel REST API.
// Server-only: it uses the Vercel token from config, which must never reach the browser.

export type DeploymentState =
  "QUEUED" | "INITIALIZING" | "BUILDING" | "READY" | "ERROR" | "CANCELED";

export type Deployment = {
  id: string;
  url: string;
  state: DeploymentState;
  target: "production" | "preview";
  createdAt: Date;
  branch: string | null;
  commitSha: string | null;
  commitMessage: string | null;
  author: string | null;
  inspectorUrl: string | null;
};

export type DeploymentsResult =
  | { status: "ok"; deployments: Deployment[]; fetchedAt: number }
  | { status: "not-configured" }
  | { status: "error"; message: string };

const IN_PROGRESS: readonly DeploymentState[] = [
  "QUEUED",
  "INITIALIZING",
  "BUILDING",
];

export function isInProgress(state: DeploymentState): boolean {
  return IN_PROGRESS.includes(state);
}

const STATES: readonly DeploymentState[] = [
  ...IN_PROGRESS,
  "READY",
  "ERROR",
  "CANCELED",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function str(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

function toDeployment(raw: unknown): Deployment | null {
  if (!isRecord(raw)) return null;
  const id = str(raw.uid);
  const url = str(raw.url);
  const rawState = raw.state ?? raw.readyState;
  const state = STATES.find((s) => s === rawState);
  const created = raw.created ?? raw.createdAt;
  if (!id || !url || !state || typeof created !== "number") return null;

  const meta = isRecord(raw.meta) ? raw.meta : {};
  return {
    id,
    url,
    state,
    target: raw.target === "production" ? "production" : "preview",
    createdAt: new Date(created),
    branch: str(meta.githubCommitRef),
    commitSha: str(meta.githubCommitSha),
    commitMessage: str(meta.githubCommitMessage),
    author:
      str(meta.githubCommitAuthorName) ?? str(meta.githubCommitAuthorLogin),
    inspectorUrl: str(raw.inspectorUrl),
  };
}

export async function getDeployments(limit = 20): Promise<DeploymentsResult> {
  const vercel = config.vercel;
  if (!vercel) return { status: "not-configured" };

  const params = new URLSearchParams({
    projectId: vercel.projectId,
    limit: String(limit),
  });
  if (vercel.teamId) params.set("teamId", vercel.teamId);

  try {
    const response = await fetch(
      `https://api.vercel.com/v6/deployments?${params}`,
      {
        headers: { Authorization: `Bearer ${vercel.token}` },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!response.ok) {
      return {
        status: "error",
        message: `Vercel API answered ${response.status} ${response.statusText}`,
      };
    }

    const body: unknown = await response.json();
    const list =
      isRecord(body) && Array.isArray(body.deployments) ? body.deployments : [];
    const deployments = list
      .map(toDeployment)
      .filter((d): d is Deployment => d !== null);
    return { status: "ok", deployments, fetchedAt: Date.now() };
  } catch (error) {
    // Only response.json() throws this: Vercel was reached, its body wasn't JSON.
    if (error instanceof SyntaxError) {
      return {
        status: "error",
        message: "Vercel answered with something other than JSON.",
      };
    }
    const message = error instanceof Error ? error.message : "Unknown error";
    return { status: "error", message: `Could not reach Vercel: ${message}` };
  }
}
