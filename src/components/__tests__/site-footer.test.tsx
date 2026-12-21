import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SiteFooter } from "@/components/site-footer";

describe("SiteFooter", () => {
  const markup = renderToStaticMarkup(<SiteFooter />);

  it("names its navigation and says which settings", () => {
    expect(markup).toMatch(/<nav[^>]*aria-label="Footer"/);
    expect(markup).toMatch(/href="\/admin\/settings"[^>]*>Admin settings</);
  });

  it("keeps the Health and GitHub links", () => {
    expect(markup).toMatch(/href="\/health"[^>]*>Health</);
    expect(markup).toMatch(
      /href="https:\/\/github\.com\/arthurjansen-plank\/plank-fde-training"[^>]*>GitHub</,
    );
  });
});
