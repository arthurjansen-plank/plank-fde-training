import { customer, customerId } from "@/lib/customer";
import { env } from "@/lib/env";
import { defaults, resolve, type Settings } from "@/lib/settings";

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
  database: Database;
  // Where analytics events go; null without POSTHOG_KEY, so nothing is sent.
  posthog: { key: string; host: string } | null;
  // Read access to PostHog's API, for the PostHog MCP server only; null
  // without POSTHOG_PROJECT_ID and POSTHOG_PERSONAL_KEY.
  posthogApi: { projectId: string; personalKey: string } | null;
  // API keys for the model providers (src/lib/providers.ts); undefined when
  // not set, and the provider says so on its first call.
  ai: {
    anthropicKey: string | undefined;
    // How the Anthropic client signs in: with the key, or with `ant auth login`.
    anthropicAuth: AnthropicAuth;
    openaiKey: string | undefined;
  };
  // Brave Search's key for the web_search tool; without it, the tool is left out.
  braveSearchKey: string | undefined;
  // Voyage AI's key for the knowledge base's embeddings; without it, find
  // searches by words only.
  voyageApiKey: string | undefined;
  // Inngest Cloud's keys (src/inngest/client.ts), needed on a Vercel deploy;
  // locally the client is in dev mode, against the dev server (npm run inngest).
  inngest: { eventKey: string | undefined; signingKey: string | undefined };
  // What /admin/prompts asks for before a change in production
  // (src/lib/admin.ts); without it, production refuses every change.
  adminPassword: string | undefined;
  // SECRETS_KEY seals stored tokens (src/lib/secrets.ts), and
  // SECRETS_KEY_PREVIOUS still opens what the key before it sealed, while a
  // reseal moves them. Each is 32 bytes; undefined when not set.
  secrets: { key: Buffer | undefined; previous: Buffer | undefined };
  // When src/inngest/watch.ts tells the team about the spend.
  alerts: { dailyDollars: number };
  // CUSTOMER: the customer this deployment serves, content/customers/<id>.json
  // (src/lib/customer.ts loads it); fieldstone when unset.
  customer: string;
  // Each task's routes and the age of a cached page: the defaults, then the
  // customer's settings, then ROUTES (src/lib/settings.ts).
  settings: Settings;
  // OUTAGE: providers or model ids that fail on purpose, before the network,
  // to rehearse a fallback (src/lib/routing.ts); empty is none.
  outage: string | undefined;
  // The web chat (/api/chat).
  chat: {
    // What one reply may cost: the reply's tokens, and how many tokens of
    // the conversation go to the model (src/lib/context.ts fits the history
    // to it and summarizes what it drops).
    maxOutputTokens: number;
    contextTokens: number;
    // How big a request may be: the whole body, and the newest question.
    maxBodyBytes: number;
    maxQuestionChars: number;
    // Requests per visitor (`limit` in `per` ms), before a 429.
    rateLimit: { limit: number; per: number };
  };
  // Generated pages (/api/generate): the page's JSON can be long, so a reply
  // may use more tokens than a chat answer; the body carries the page on
  // screen when the request edits it.
  generate: {
    maxOutputTokens: number;
    maxBodyBytes: number;
    maxPromptChars: number;
  };
};

// Where requests are stored (src/lib/db.ts):
// - a postgres:// URL: that Postgres server, through postgres.js;
// - memory://: an embedded Postgres (PGlite) that lives in memory, for tests;
// - no URL: an embedded Postgres in .data/pg, kept between restarts; on
//   Vercel, whose disk is read-only, it lives in memory instead.
export type Database =
  { driver: "postgres"; url: string } | { driver: "pglite"; dataDir: string };

// Events go to PostHog's US cloud. A project in the EU cloud would need
// https://eu.i.posthog.com here instead.
export const POSTHOG_HOST = "https://us.i.posthog.com";
// PostHog's API for reading data lives on the app's address, not the
// ingestion one above.
export const POSTHOG_API_HOST = "https://us.posthog.com";

export const MEMORY_DATABASE = "memory://";
const LOCAL_DATA_DIR = ".data/pg";

export function toDatabase(
  url: string | undefined,
  onVercel: boolean,
): Database {
  if (!url) {
    return {
      driver: "pglite",
      dataDir: onVercel ? MEMORY_DATABASE : LOCAL_DATA_DIR,
    };
  }
  if (url === MEMORY_DATABASE) return { driver: "pglite", dataDir: url };
  if (/^postgres(ql)?:\/\//.test(url)) return { driver: "postgres", url };
  throw new Error("DATABASE_URL must start with postgres:// or be memory://");
}

// "key" reads ANTHROPIC_API_KEY. "login" uses the browser sign-in that
// `ant auth login` saved in ~/.config/anthropic, billed to the same Console
// organization, so no key sits in .env.local. Empty means "key".
export const ANTHROPIC_AUTHS = ["key", "login"] as const;
export type AnthropicAuth = (typeof ANTHROPIC_AUTHS)[number];

export function toAnthropicAuth(value: string | undefined): AnthropicAuth {
  if (!value) return "key";
  if ((ANTHROPIC_AUTHS as readonly string[]).includes(value)) {
    return value as AnthropicAuth;
  }
  throw new Error("ANTHROPIC_AUTH must be key or login");
}

// The dollars a day of model calls may cost before WorkBot alerts. Empty
// means 5. A value that isn't an amount fails here: an alert that can never
// fire looks the same as a quiet day.
export function toDailyDollars(value: string | undefined): number {
  if (!value?.trim()) return 5;
  const dollars = Number(value);
  if (Number.isFinite(dollars) && dollars >= 0) return dollars;
  throw new Error("ALERT_DAILY_DOLLARS must be an amount, such as 5 or 2.50");
}

// A sealing key: 32 bytes written in base64, or nothing. Anything else is
// refused at start, so a mistyped key never seals a token.
export function toSecretsKey(
  name: string,
  value: string | undefined,
): Buffer | undefined {
  if (!value?.trim()) return undefined;
  const text = value.trim();
  const key = Buffer.from(text, "base64");
  if (key.length === 32 && key.toString("base64") === text) return key;
  throw new Error(
    `${name} must be 32 bytes in base64 (openssl rand -base64 32 makes one)`,
  );
}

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
  database: toDatabase(env.databaseUrl, env.onVercel),
  posthog: env.posthogKey
    ? {
        key: env.posthogKey,
        host: POSTHOG_HOST,
      }
    : null,
  posthogApi:
    env.posthogProjectId && env.posthogPersonalKey
      ? {
          projectId: env.posthogProjectId,
          personalKey: env.posthogPersonalKey,
        }
      : null,
  ai: {
    anthropicKey: env.anthropicApiKey || undefined,
    anthropicAuth: toAnthropicAuth(env.anthropicAuth),
    openaiKey: env.openaiApiKey || undefined,
  },
  braveSearchKey: env.braveSearchKey || undefined,
  voyageApiKey: env.voyageApiKey || undefined,
  inngest: {
    eventKey: env.inngestEventKey || undefined,
    signingKey: env.inngestSigningKey || undefined,
  },
  adminPassword: env.adminPassword || undefined,
  secrets: {
    key: toSecretsKey("SECRETS_KEY", env.secretsKey),
    previous: toSecretsKey("SECRETS_KEY_PREVIOUS", env.secretsKeyPrevious),
  },
  alerts: { dailyDollars: toDailyDollars(env.alertDailyDollars) },
  customer: customerId,
  settings: resolve(defaults, customer.settings, env.routes),
  outage: env.outage || undefined,
  chat: {
    maxOutputTokens: 2_000,
    contextTokens: 6_000,
    maxBodyBytes: 200_000,
    maxQuestionChars: 4_000,
    rateLimit: { limit: 20, per: 5 * 60_000 },
  },
  generate: {
    maxOutputTokens: 8_000,
    maxBodyBytes: 200_000,
    maxPromptChars: 2_000,
  },
};
