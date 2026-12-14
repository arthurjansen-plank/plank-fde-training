import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { EXAMPLES, Generator } from "@/components/generator";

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
});
