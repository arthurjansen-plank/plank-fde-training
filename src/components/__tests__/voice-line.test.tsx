import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { VoiceLine } from "@/components/voice-line";

// The page as first sent: no call yet. The call itself runs on the reducer
// (voice-model.test.ts) and /api/voice (its route test).
describe("VoiceLine", () => {
  it("renders a ready line: the status, Start the call, the waveform and the typed fallback", () => {
    const html = renderToStaticMarkup(
      <VoiceLine assistant="WorkBot" teamLabels={{ finance: "Finance" }} />,
    );
    expect(html).toMatch(/role="status" data-state="idle"[^>]*>.*Ready/);
    expect(html).toMatch(/>Start the call<\/button>/);
    expect(html).not.toContain("End the call");
    expect(html).toContain('data-wave="idle"');
    expect(html).toContain('placeholder="No microphone? Type here instead…"');
    expect(html).toContain("You can cut in at any time.");
    // No filed request and no error before a call.
    expect(html).not.toContain("Open the request");
    expect(html).not.toContain('role="alert"');
  });
});
