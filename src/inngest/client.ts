import { Inngest } from "inngest";

import { config } from "@/lib/config";

// WorkBot's Inngest client: how the app sends events and defines its durable
// functions. The engine runs them, calling the app back on /api/inngest: the
// dev server on your machine (npm run inngest), Inngest Cloud on Vercel.
//
// Dev mode, where calls need no signature, comes from where the app runs,
// never from a missing key: a Vercel deploy (production or preview) is always
// in cloud mode, so if its signing key is ever missing, every call to
// /api/inngest is refused instead of being let through unsigned.
export const inngest = new Inngest({
  id: "workbot",
  eventKey: config.inngest.eventKey,
  signingKey: config.inngest.signingKey,
  isDev: config.environment === "development" || config.environment === "test",
});
