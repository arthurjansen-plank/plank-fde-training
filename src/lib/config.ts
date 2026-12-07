import { env } from "@/lib/env";

// The app's configuration: one typed object, built from `env`.
// Code that needs a setting imports `config` from here instead of reading `env`,
// so names, defaults and derived values live in one place.

// Where the app runs: a Vercel production or preview deploy, or your machine
// ("test" when NODE_ENV is test, "development" otherwise).
export type Environment = "production" | "preview" | "development" | "test";

export type AppConfig = {
  app: {
    name: string;
    service: string;
  };
  environment: Environment;
  isProduction: boolean;
  deployment: {
    // The deployed Git commit, shortened to 7 characters; "local" on your machine.
    commit: string;
  };
  // Credentials for the Vercel API; null when not set, so /admin/settings can say so.
  vercel: {
    token: string;
    projectId: string;
    teamId: string | null;
  } | null;
};

// Fallbacks for your machine, where Vercel sets no variables.
const LOCAL_COMMIT = "local";

function toEnvironment(
  vercelEnv: string | undefined,
  nodeEnv: string | undefined,
): Environment {
  if (vercelEnv === "production" || vercelEnv === "preview") return vercelEnv;
  return nodeEnv === "test" ? "test" : "development";
}

function shortCommit(sha: string | undefined): string {
  return sha ? sha.slice(0, 7) : LOCAL_COMMIT;
}

export const config: AppConfig = {
  app: {
    name: "WorkBot",
    service: "workbot",
  },
  environment: toEnvironment(env.vercelEnv, env.nodeEnv),
  isProduction: env.isProduction,
  deployment: {
    commit: shortCommit(env.commitSha),
  },
  vercel:
    env.vercelToken && env.vercelProjectId
      ? {
          token: env.vercelToken,
          projectId: env.vercelProjectId,
          teamId: env.vercelTeamId || null,
        }
      : null,
};
