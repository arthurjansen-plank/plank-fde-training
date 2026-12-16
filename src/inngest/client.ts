import { Inngest } from "inngest";

import { config } from "@/lib/config";

// WorkBot's Inngest client: how the app sends events and defines its durable
// functions. The engine runs them, calling the app back on /api/inngest: the
// dev server on your machine (npm run inngest), Inngest Cloud in production.
// No signing key means dev mode, so a clone runs against the dev server with
// no account.
export const inngest = new Inngest({
  id: "workbot",
  eventKey: config.inngest.eventKey,
  signingKey: config.inngest.signingKey,
  isDev: !config.inngest.signingKey,
});
