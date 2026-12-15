import { describe, expect, it } from "vitest";

import { voiceTurn } from "@/lib/voice";
import type { Turn } from "@/lib/voice-model";
import { chatModel } from "@/lib/web-chat";

// A whole call on the real small model (chatModel("small")): run with
// npm run test:live, never npm test. The caller's answers are fixed, so
// they answer whatever WorkBot asks; the request lands in the test database.

const CALLER = [
  "Hi, the printer in the finance corner keeps printing blank pages since this morning.",
  "It's the HP LaserJet next to the finance desks. We tried a new toner cartridge and it didn't help.",
  "Yes, we're stuck: finance has to send the customer invoices out by noon today and can't print them.",
];

describe("voiceTurn on the real API", () => {
  it("files a caller's printer report as an open, high-priority request", async () => {
    const turns: Turn[] = [];
    let dollars = 0;
    let filed;
    for (const words of CALLER) {
      turns.push({ who: "caller", text: words });
      const turn = await voiceTurn(turns, chatModel("small"), {
        onCost: (cost) => {
          dollars += cost.dollars ?? 0;
        },
      });
      turns.push({ who: "workbot", text: turn.say });
      expect(turn.say.length).toBeLessThanOrEqual(300);
      if (turn.done) {
        filed = turn.request;
        break;
      }
    }
    console.info(
      `${turns.map((t) => `${t.who}: ${t.text}`).join("\n")}\n($${dollars.toFixed(6)})`,
    );

    expect(filed).toBeDefined();
    expect(filed).toMatchObject({ status: "open", priority: "high" });
    expect(filed?.title).toMatch(/printer|laserjet/i);
    // At most 2 questions, then the line that names the team and title.
    expect(turns.filter((t) => t.who === "workbot").length).toBeLessThanOrEqual(
      3,
    );
    expect(turns.at(-1)?.text).toContain(filed?.title);
  });
});
