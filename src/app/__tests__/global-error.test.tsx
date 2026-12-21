import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import GlobalError from "@/app/global-error";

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
});
