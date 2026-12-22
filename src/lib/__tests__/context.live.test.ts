import type { UIMessage } from "ai";
import { describe, expect, it } from "vitest";

import { SUMMARY_WORDS, summarize } from "../context";
import { aiModel } from "@/lib/routing";
import { type ReplyCost } from "../web-chat";

// The summarizer on the real API: run with npm run test:live, never npm test.

const MODEL = "claude-haiku-5-5";

const say = (
  id: string,
  role: "user" | "assistant",
  text: string,
): UIMessage => ({
  id,
  role,
  parts: [{ type: "text", text }],
});

describe("summarize() on the real API", () => {
  it(`${MODEL} summarizes 3 messages in under ${SUMMARY_WORDS} words`, async () => {
    const costs: ReplyCost[] = [];
    const summary = await summarize(
      aiModel("anthropic", MODEL),
      [
        say(
          "m1",
          "user",
          "I'm Priya from Finance. Our team needs 4 new laptops for the interns starting on January 12.",
        ),
        say(
          "m2",
          "assistant",
          "Equipment goes through Operations: file a request at /requests/new with the team set to Operations, the number of laptops and the start date.",
        ),
        say(
          "m3",
          "user",
          'Done, I filed it as "Laptops for the January interns". Budget is 6,000 dollars.',
        ),
      ],
      { onCost: (cost) => costs.push(cost) },
    );
    console.info("summary:", summary, "cost:", costs[0]?.dollars);
    expect(summary.split(/\s+/).length).toBeLessThanOrEqual(SUMMARY_WORDS);
    expect(summary).toMatch(/laptop/i);
    expect(summary).toMatch(/January|interns/i);
  });
});
