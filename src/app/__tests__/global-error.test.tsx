import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import GlobalError from "@/app/global-error";
import type * as ButtonModule from "@/components/ui/button";

// Static markup has no events, so the button keeps its onClick for the test.
const button = vi.hoisted(() => ({
  onClick: undefined as (() => void) | undefined,
}));

vi.mock("@/components/ui/button", async (importOriginal) => ({
  ...(await importOriginal<typeof ButtonModule>()),
  Button: ({ children, onClick }: ComponentProps<"button">) => {
    button.onClick = onClick as (() => void) | undefined;
    return <button type="button">{children}</button>;
  },
}));

describe("the global error page (src/app/global-error.tsx)", () => {
  it("renders a whole document with a retry, a way home and the digest, never the message", () => {
    const error = Object.assign(
      new Error('relation "requests" does not exist at db.internal:5432'),
      { digest: "4021370917" },
    );
    const html = renderToStaticMarkup(
      <GlobalError error={error} retry={vi.fn()} />,
    );

    expect(html).toContain("<html");
    expect(html).toContain("<body");
    expect(html).toContain("Something went wrong");
    expect(html).toContain("Try again");
    expect(html).toContain('href="/"');
    expect(html).toContain("4021370917");
    expect(html).not.toContain("db.internal");
    expect(html).not.toContain("relation");
  });

  it("calls retry when Try again is clicked", () => {
    const retry = vi.fn();
    renderToStaticMarkup(
      <GlobalError error={new Error("boom")} retry={retry} />,
    );
    expect(retry).not.toHaveBeenCalled();

    button.onClick?.();

    expect(retry).toHaveBeenCalledOnce();
  });
});
