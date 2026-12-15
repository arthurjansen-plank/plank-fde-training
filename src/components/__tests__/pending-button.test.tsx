import { Search } from "lucide-react";
import { useFormStatus } from "react-dom";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PendingButton } from "@/components/pending-button";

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

const investigate = (
  <PendingButton
    label="Investigate"
    busy="Investigating…"
    icon={<Search aria-hidden />}
  />
);

describe("PendingButton", () => {
  afterEach(() => status(false));

  it("is a submit button with its label and icon while idle", () => {
    status(false);
    const html = renderToStaticMarkup(investigate);
    expect(html).toContain('type="submit"');
    expect(html).toContain(">Investigate</button>");
    expect(html).toContain("lucide-search");
    expect(html).not.toMatch(/ disabled=""/);
    expect(html).not.toContain("animate-spin");
  });

  it("is disabled with a spinner and the busy label while its form is pending", () => {
    status(true);
    const html = renderToStaticMarkup(investigate);
    expect(html).toMatch(/ disabled=""/);
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("animate-spin");
    expect(html).toContain("Investigating…");
    expect(html).not.toContain("lucide-search");
  });

  it("can be a plain button, as the upload's is", () => {
    status(true);
    const html = renderToStaticMarkup(
      <PendingButton
        type="button"
        variant="outline"
        label="Attach a recording"
        busy="Reading the recording…"
      />,
    );
    expect(html).toContain('type="button"');
    expect(html).toContain("Reading the recording…");
  });
});
