import { useActionState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InvestigateForm } from "../investigate-form";

// The message comes from the last run, which a static render can't make, so
// the test sets what useActionState returns.
vi.mock("react", async (importOriginal) => {
  const react = await importOriginal<typeof import("react")>();
  return { ...react, useActionState: vi.fn(react.useActionState) };
});

const action = async () => undefined;

describe("InvestigateForm", () => {
  afterEach(() => vi.mocked(useActionState).mockRestore());

  it("is a form with the button and no message before a run", () => {
    const html = renderToStaticMarkup(
      <InvestigateForm action={action} label="Investigate" />,
    );
    expect(html).toContain("<form");
    expect(html).toMatch(/>Investigate<\/button>/);
    expect(html).not.toContain('role="alert"');
  });

  it("shows the message when the last run made no report", () => {
    vi.mocked(useActionState).mockReturnValueOnce([
      "A request can be investigated 3 times an hour. Try again in 12 min.",
      vi.fn(),
      false,
    ]);
    const html = renderToStaticMarkup(
      <InvestigateForm action={action} label="Investigate again" />,
    );
    expect(html).toMatch(
      /role="alert"[^>]*>A request can be investigated 3 times an hour/,
    );
  });
});
