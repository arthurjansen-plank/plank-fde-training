import { renderToStaticMarkup } from "react-dom/server";
import { useFormStatus } from "react-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InvestigateButton } from "@/components/investigate-button";

// useFormStatus only reports pending inside a submitting form, so the test
// sets what it returns.
vi.mock("react-dom", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-dom")>()),
  useFormStatus: vi.fn(() => ({ pending: false })),
}));

const status = (pending: boolean) =>
  vi
    .mocked(useFormStatus)
    .mockReturnValue({ pending } as ReturnType<typeof useFormStatus>);

describe("InvestigateButton", () => {
  afterEach(() => status(false));

  it("is a submit button with its label while idle", () => {
    status(false);
    const html = renderToStaticMarkup(<InvestigateButton />);
    expect(html).toContain('type="submit"');
    expect(html).toContain("Investigate");
    expect(html).not.toMatch(/ disabled=""/);
    expect(html).not.toContain("animate-spin");
  });

  it("takes another label, such as Investigate again", () => {
    status(false);
    expect(
      renderToStaticMarkup(<InvestigateButton label="Investigate again" />),
    ).toContain("Investigate again");
  });

  it("is disabled with a spinner and Investigating… while the run is on", () => {
    status(true);
    const html = renderToStaticMarkup(<InvestigateButton />);
    expect(html).toMatch(/ disabled=""/);
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("animate-spin");
    expect(html).toContain("Investigating…");
  });
});
