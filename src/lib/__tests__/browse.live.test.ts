import { describe, expect, it } from "vitest";

import { browse } from "@/lib/browse";
import { chromeBrowser } from "@/lib/browser-agent";
import { chatModel } from "@/lib/web-chat";

// The browser agent on the real Chrome and the real small model: run with
// npm run test:live, never npm test. The portal is a fixture with no API: the
// status is only on screen, after typing the number and pressing Look up.

const MODEL = "claude-haiku-5-5";
const PORTAL = new URL("../fixtures/legacy-portal.html", import.meta.url).href;

describe("browse() on the legacy invoice portal", () => {
  it(`${MODEL} reads INV-4411's payment status off the screen, word for word`, async () => {
    const browser = await chromeBrowser(PORTAL);
    try {
      const result = await browse(
        "Find the payment status of invoice INV-4411 and report it word for word.",
        PORTAL,
        chatModel({ provider: "anthropic", model: MODEL }),
        browser,
        { maxSteps: 10 },
      );
      console.info(
        `${result.steps.map((s, i) => `${i + 1}. ${s.action.action} (${s.action.why})`).join("\n")}\n${result.status}: ${result.text} · ${result.steps.length} steps · $${result.dollars?.toFixed(4)}`,
      );

      expect(result.status).toBe("done");
      expect(result.text).toContain(
        "Paid on 2026-09-10 by ACH, reference FS-88213",
      );
      const kinds = result.steps.map((s) => s.action.action);
      expect(kinds).toContain("type");
      expect(kinds).toContain("click");
      expect(result.dollars).toBeLessThan(0.05);
    } finally {
      await browser.close();
    }
  }, 120_000);
});
