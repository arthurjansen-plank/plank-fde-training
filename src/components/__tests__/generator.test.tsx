import { useUIStream } from "@json-render/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { RATE_LIMITED } from "@/app/api/generate/types";
import { EXAMPLES, Generator } from "@/components/generator";

// An error only reaches useUIStream from a real request, so the test sets what
// it returns.
vi.mock("@json-render/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@json-render/react")>()),
  useUIStream: vi.fn(() => stream(null)),
}));

function stream(error: Error | null): ReturnType<typeof useUIStream> {
  return {
    spec: null,
    isStreaming: false,
    error,
    send: vi.fn(),
    clear: vi.fn(),
  } as unknown as ReturnType<typeof useUIStream>;
}

function failedWith(message: string): string {
  vi.mocked(useUIStream).mockReturnValueOnce(stream(new Error(message)));
  return renderToStaticMarkup(<Generator />);
}

describe("Generator", () => {
  const html = renderToStaticMarkup(<Generator />);

  it("asks for a description", () => {
    expect(html).toContain('aria-label="Describe a page"');
    expect(html).toContain("Generate");
  });

  it("offers the three examples: a dashboard, a form and a timeline", () => {
    expect(EXAMPLES.map((e) => e.label)).toEqual([
      "Operations dashboard",
      "Intake form",
      "Timeline of requests",
    ]);
    for (const example of EXAMPLES) expect(html).toContain(example.label);
  });

  it("says plainly when it is rate limited", () => {
    // The message useUIStream builds from the route's real 429 body.
    const alert = failedWith(RATE_LIMITED);
    expect(alert).toContain("Too many pages for now. Try again in a minute.");
    expect(alert).not.toContain(RATE_LIMITED);
  });

  it("shows any other error's message", () => {
    expect(failedWith("HTTP error: 500")).toContain("HTTP error: 500");
  });
});
