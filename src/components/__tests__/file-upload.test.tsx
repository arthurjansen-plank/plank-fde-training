import { cloneElement, useActionState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FileUpload } from "@/components/file-upload";

// A message comes back from the last upload, which a static render can't
// make, so the test sets what useActionState returns.
vi.mock("react", async (importOriginal) => {
  const react = await importOriginal<typeof import("react")>();
  return { ...react, useActionState: vi.fn(react.useActionState) };
});

const upload = (
  <FileUpload
    action={async () => undefined}
    name="document"
    accept=".pdf,image/png,image/jpeg,image/webp"
    label="File it from a document"
    busy="Reading the document…"
    inputLabel="Document"
  />
);

describe("FileUpload", () => {
  afterEach(() => vi.mocked(useActionState).mockRestore());

  it("renders a hidden picker for the given types, under the given name, and a button", () => {
    const html = renderToStaticMarkup(upload);
    expect(html).toContain('type="file"');
    expect(html).toContain('name="document"');
    expect(html).toContain('accept=".pdf,image/png,image/jpeg,image/webp"');
    expect(html).toContain('aria-label="Document"');
    expect(html).toContain('type="button"');
    expect(html).toContain(">File it from a document</button>");
    expect(html).not.toContain('role="alert"');
  });

  it("takes several files in one choice only when asked to", () => {
    expect(renderToStaticMarkup(upload)).not.toContain("multiple");
    expect(
      renderToStaticMarkup(cloneElement(upload, { multiple: true })),
    ).toContain('multiple=""');
  });

  it("shows why the last file wasn't taken", () => {
    vi.mocked(useActionState).mockReturnValue([
      "Send a PDF, PNG, JPEG or WebP file.",
      () => {},
      false,
    ]);
    expect(renderToStaticMarkup(upload)).toContain(
      '<p role="alert" class="max-w-xs text-sm text-destructive text-right">Send a PDF, PNG, JPEG or WebP file.</p>',
    );
  });
});
