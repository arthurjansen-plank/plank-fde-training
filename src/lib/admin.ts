import { createHash, timingSafeEqual } from "node:crypto";

import { headers } from "next/headers";

import { config } from "@/lib/config";
import { rateLimiter } from "@/lib/rate-limit";

// Who may change what every visitor gets. WorkBot has no login yet, so in
// production a change asks for ADMIN_PASSWORD; on your machine it doesn't.

// Tries from one address, right or wrong: 10 an hour, per server instance.
const tries = rateLimiter({ limit: 10, windowMs: 60 * 60 * 1000 });

const digest = (text: string) => createHash("sha256").update(text).digest();

// Undefined when the change may go on, or the message to show.
export async function refuseAdmin(
  password: string,
): Promise<string | undefined> {
  if (!config.isProduction) return undefined;
  if (!config.adminPassword) {
    return "Changes are off here: ADMIN_PASSWORD isn't set on the server.";
  }
  const address =
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown";
  // Counted before it is checked, so tries sent together count too.
  const allowed = tries.hit(address);
  if (!allowed.ok) {
    return `Too many tries. Try again in ${Math.ceil(allowed.retryAfterSeconds / 60)} min.`;
  }
  // Digests have one length, and comparing them takes the same time however
  // much of the guess is right.
  return timingSafeEqual(digest(password), digest(config.adminPassword))
    ? undefined
    : "That isn't the admin password.";
}
