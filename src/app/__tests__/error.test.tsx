import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import ErrorPage from "@/app/error";
import NotFound from "@/app/not-found";

function render(error: unknown) {
  return renderToStaticMarkup(<ErrorPage error={error} retry={vi.fn()} />);
}

// What a Server Component error looks like in the browser, in production.
function serverError(digest: string) {
  return Object.assign(
    new Error("An error occurred in the Server Components render."),
    {
      digest,
    },
  );
}

describe("the error boundary (src/app/error.tsx)", () => {
  it("says something went wrong, with a way to retry and a way home", () => {
    const html = render(serverError("4021370917"));
    expect(html).toContain("Something went wrong");
    expect(html).toContain("Try again");
    expect(html).toContain('href="/"');
  });

  it("shows the digest, the id that finds the error in the server logs", () => {
    expect(render(serverError("4021370917"))).toContain("4021370917");
  });

  it("never shows the error's message, which can hold internal details", () => {
    const html = render(
      new Error('relation "requests" does not exist at db.internal:5432'),
    );
    expect(html).not.toContain("db.internal");
    expect(html).not.toContain("relation");
    expect(html).not.toContain("Error reference");
  });

  it("copes with a thrown value that is not an Error", () => {
    for (const thrown of ["boom", null, 42, { digest: 7 }]) {
      expect(render(thrown)).toContain("Something went wrong");
    }
  });

  it("leaves 404s to the not-found page", () => {
    const html = renderToStaticMarkup(<NotFound />);
    expect(html).toContain("Page not found");
    expect(html).not.toContain("Something went wrong");
  });
});
