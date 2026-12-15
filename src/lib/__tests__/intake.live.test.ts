import { describe, expect, it } from "vitest";

import { triage } from "@/lib/intake";
import { costOf } from "@/lib/providers";
import { chatModel } from "@/lib/web-chat";

// Intake's triage on the real small model: run with npm run test:live, never
// npm test. Signs in like the web chat: the key, or `ant auth login`.

const MODEL = "claude-haiku-5-5";

const MESSAGE = `Hi everyone,

Hope your week is going well. Since this morning the label printer at the
packing station in warehouse B keeps jamming: every second label comes out
crumpled and we have to reprint it. We already changed the roll and cleaned
the rollers. We can still ship, but it is slowing the packing line down a lot.

Could someone take a look?

Thanks a lot,
Dana Brooks
Warehouse B, packing`;

describe("triage() on the real API", () => {
  it(`${MODEL} sends a jammed label printer to operations, with a title that names it`, async () => {
    let dollars = 0;
    const result = await triage(
      MESSAGE,
      chatModel({ provider: "anthropic", model: MODEL }),
      {
        onCost: (cost) => {
          dollars = cost.dollars ?? costOf(MODEL, cost) ?? 0;
        },
      },
    );
    console.info(
      `${JSON.stringify(result, null, 2)}\n($${dollars.toFixed(6)})`,
    );

    expect(result.team).toBe("operations");
    expect(["high", "medium"]).toContain(result.priority);
    expect(result.title.length).toBeLessThan(120);
    expect(result.title.toLowerCase()).toMatch(/printer|label/);
    // The body keeps the facts, without the greeting or the signature.
    expect(result.body).toMatch(/roll/i);
    expect(result.body).not.toMatch(/Dana Brooks/);
    expect(dollars).toBeLessThan(0.01);
  });
});
