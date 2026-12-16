import { Inngest } from "inngest";

import { config } from "@/lib/config";

// WorkBot's Inngest client: how the app sends events and defines its durable
// functions. The engine runs them, calling the app back on /api/inngest: the
// dev server on your machine (npm run inngest), Inngest Cloud on Vercel.
//
// Dev mode, where calls need no signature, is only for next dev and the tests
// (NODE_ENV not production), never from a missing key or a missing VERCEL_ENV:
// every production build, on Vercel or any other host, is in cloud mode, so if
// its signing key is missing, every call to /api/inngest is refused instead
// of being let through unsigned.
export const inngest = new Inngest({
  id: "workbot",
  eventKey: config.inngest.eventKey,
  signingKey: config.inngest.signingKey,
  isDev: !config.isProduction,
});
