import { env } from "@/lib/env";

// The app's configuration: one typed object, built from `env`.
// Code that needs a setting imports `config` from here instead of reading `env`,
// so names, defaults and derived values live in one place.

export type Environment = "development" | "production" | "test";

export type AppConfig = {
  app: {
    name: string;
    service: string;
  };
  environment: Environment;
  isProduction: boolean;
  deployment: {
    // The Git commit that is deployed; null when running locally.
    commit: string | null;
  };
  // Credentials for the Vercel API; null when not set, so /settings can say so.
  vercel: {
    token: string;
    projectId: string;
    teamId: string | null;
  } | null;
};

function toEnvironment(value: string | undefined): Environment {
  return value === "production" || value === "test" ? value : "development";
}

export const config: AppConfig = {
  app: {
    name: "WorkBot",
    service: "workbot",
  },
  environment: toEnvironment(env.nodeEnv),
  isProduction: env.isProduction,
  deployment: {
    commit: env.commitSha ?? null,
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
