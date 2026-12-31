// The only module that reads process.env. Everything else imports `env` from here.
// ESLint blocks `process` in every other file under src/.
//
// To add a variable:
//   - Server-only (secrets, API keys): `apiKey: required("API_KEY", process.env.API_KEY)`.
//     Next.js never sends these to the browser.
//   - Browser (NEXT_PUBLIC_*): write it out in full, as `process.env.NEXT_PUBLIC_NAME`.
//     Next.js only inlines that exact form into client code, at build time.
//   - Add the name to .env.example so others know it exists.

export function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(`Missing environment variable: ${name}`);
  }
  return value;
}

export const env = {
  nodeEnv: process.env.NODE_ENV,
  isProduction: process.env.NODE_ENV === "production",
  // "1" on Vercel's own machines, at build and run time. Unlike VERCEL_ENV,
  // a local .env pulled from Vercel doesn't set it.
  onVercel: process.env.VERCEL === "1",
  // Set by Vercel on every deploy; undefined when running locally.
  vercelEnv: process.env.VERCEL_ENV,
  commitSha: process.env.VERCEL_GIT_COMMIT_SHA,
  // Optional: lets /admin/settings list deployments from the Vercel API. Server-only.
  vercelToken: process.env.VERCEL_TOKEN,
  vercelProjectId: process.env.VERCEL_PROJECT_ID,
  vercelTeamId: process.env.VERCEL_TEAM_ID,
  // Optional: where requests are stored. Server-only. See src/lib/config.ts.
  databaseUrl: process.env.DATABASE_URL,
  // Optional: the PostHog project key for analytics. Server-only.
  posthogKey: process.env.POSTHOG_KEY,
  // Optional: for the PostHog MCP server (mcp/posthog.ts) only, never the app.
  // A personal API key is a secret for your whole PostHog account.
  posthogProjectId: process.env.POSTHOG_PROJECT_ID,
  posthogPersonalKey: process.env.POSTHOG_PERSONAL_KEY,
  // Optional: model provider API keys (src/lib/providers.ts). Server-only.
  anthropicApiKey: process.env.ANTHROPIC_API_KEY,
  // Optional: "login" signs in to Anthropic with `ant auth login` instead of a key.
  anthropicAuth: process.env.ANTHROPIC_AUTH,
  openaiApiKey: process.env.OPENAI_API_KEY,
  // Optional: the customer a deployment serves, content/customers/<id>.json. Server-only.
  customer: process.env.CUSTOMER,
  // Optional: task=provider/size pairs that put a route first (src/lib/routing.ts). Server-only.
  routes: process.env.ROUTES,
  // Optional: providers or model ids that fail on purpose (src/lib/routing.ts). Server-only.
  outage: process.env.OUTAGE,
  // Optional: Brave Search, for the web_search tool (src/lib/web.ts). Server-only.
  braveSearchKey: process.env.BRAVE_SEARCH_KEY,
  // Optional: Voyage AI, for the knowledge base's embeddings (src/lib/embeddings.ts). Server-only.
  voyageApiKey: process.env.VOYAGE_API_KEY,
  // Optional: the ticketing system, a GitHub repository (owner/name) reached
  // through GitHub's MCP server (src/lib/github.ts). Server-only.
  githubToken: process.env.GITHUB_TOKEN,
  githubRepo: process.env.GITHUB_REPO,
  // Optional: the secret GitHub signs each issues webhook with. Server-only.
  githubWebhookSecret: process.env.GITHUB_WEBHOOK_SECRET,
  inngestEventKey: process.env.INNGEST_EVENT_KEY,
  inngestSigningKey: process.env.INNGEST_SIGNING_KEY,
  // Optional: who may change the prompts in production (src/lib/admin.ts). Server-only.
  adminPassword: process.env.ADMIN_PASSWORD,
  // Optional: the key that seals stored tokens, and the one before it while a
  // reseal moves them (src/lib/secrets.ts). Server-only.
  secretsKey: process.env.SECRETS_KEY,
  secretsKeyPrevious: process.env.SECRETS_KEY_PREVIOUS,
  // Optional: the day's spend that alerts the team (src/inngest/watch.ts). Server-only.
  alertDailyDollars: process.env.ALERT_DAILY_DOLLARS,
} as const;
