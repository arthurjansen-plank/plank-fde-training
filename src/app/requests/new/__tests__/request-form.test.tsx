import { useActionState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { RequestForm } from "../request-form";

// A static render never submits, so a test hands the form the state the
// action would have returned.
vi.mock("react", async (importOriginal) => {
  const react = await importOriginal<typeof import("react")>();
  return { ...react, useActionState: vi.fn(react.useActionState) };
});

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

  it("leaves validation to the server and shows the errors it returns", () => {
    vi.mocked(useActionState).mockReturnValueOnce([
      { errors: { title: ["Title needs at least 3 characters"] } },
      () => {},
      false,
    ]);
    const returned = renderToStaticMarkup(
      <RequestForm teams={[]} priorities={[]} />,
    );

    expect(returned).toMatch(/<form[^>]*novalidate/i);
    expect(returned).toContain("Title needs at least 3 characters");
    expect(returned).toMatch(/<input[^>]*aria-invalid="true"/);
  });

  it("shows no errors before the first submit", () => {
    expect(markup).not.toContain("text-destructive");
  });
});
