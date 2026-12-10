import { describe, expect, it } from "vitest";

import { catalog } from "@/lib/catalog";

describe("catalog", () => {
  it("offers at least 15 components", () => {
    expect(catalog.componentNames.length).toBeGreaterThanOrEqual(15);
  });

  it("names the main components and the submit_request action in the prompt", () => {
    const prompt = catalog.prompt();
    for (const name of [
      "Page",
      "Grid",
      "Card",
      "Metric",
      "Table",
      "BarChart",
      "LineChart",
      "PieChart",
      "Timeline",
      "Tabs",
      "Form",
      "Select",
      "Button",
      "submit_request",
    ]) {
      expect(prompt).toContain(name);
    }
  });

  it("keeps props narrow: a grid takes 2 to 4 columns, a badge a known tone", () => {
    const grid = catalog.data.components.Grid.props;
    expect(grid.safeParse({ columns: 3 }).success).toBe(true);
    expect(grid.safeParse({ columns: 1 }).success).toBe(false);
    expect(grid.safeParse({ columns: 5 }).success).toBe(false);

    const badge = catalog.data.components.Badge.props;
    expect(badge.safeParse({ text: "High", tone: "warning" }).success).toBe(
      true,
    );
    expect(badge.safeParse({ text: "High", tone: "purple" }).success).toBe(
      false,
    );
  });

  it("accepts a page built from its components and rejects an unknown type", () => {
    const page = {
      root: "page",
      elements: {
        page: {
          type: "Page",
          props: { title: "Requests", description: null },
          children: ["open"],
        },
        open: {
          type: "Metric",
          props: { label: "Open", value: 4, hint: null, tone: null },
          children: [],
        },
      },
    };
    expect(catalog.validate(page).success).toBe(true);

    const script = {
      ...page,
      elements: {
        ...page.elements,
        open: { type: "Script", props: { src: "x.js" }, children: [] },
      },
    };
    expect(catalog.validate(script).success).toBe(false);
  });
});
