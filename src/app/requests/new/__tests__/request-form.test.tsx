import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { RequestForm } from "../request-form";

describe("RequestForm", () => {
  const markup = renderToStaticMarkup(
    <RequestForm
      teams={[
        { value: "operations", label: "Operations" },
        { value: "finance", label: "Finance" },
      ]}
      priorities={[
        { value: "low", label: "Low" },
        { value: "medium", label: "Medium" },
      ]}
    />,
  );

  it("has an input, a textarea and 2 native selects, named like the schema", () => {
    expect(markup).toMatch(/<input[^>]*name="title"/);
    expect(markup).toMatch(/<textarea[^>]*name="details"/);
    expect(markup).toMatch(/<select[^>]*name="team"/);
    expect(markup).toMatch(/<select[^>]*name="priority"/);
  });

  it("fills the selects from the lists it is given", () => {
    expect(markup).toContain('<option data-slot="native-select-option" class');
    expect(markup).toContain(">Operations</option>");
    expect(markup).toContain(">Finance</option>");
    expect(markup).toContain('value="medium"');
  });

  it("stops typing at the schema's limits", () => {
    const title = markup.match(/<input[^>]*name="title"[^>]*>/)?.[0];
    const details = markup.match(/<textarea[^>]*name="details"[^>]*>/)?.[0];

    expect(title).toMatch(/maxlength="120"/i);
    expect(details).toMatch(/maxlength="2000"/i);
  });

  it("shows no errors before the first submit", () => {
    expect(markup).not.toContain("text-destructive");
  });
});
