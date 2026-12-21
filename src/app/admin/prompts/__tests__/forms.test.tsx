import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../actions", () => ({ addPrompt: vi.fn(), saveSplit: vi.fn() }));

import { SplitForm, VersionForm } from "../forms";

const VERSIONS = [
  { version: 2, note: "End with a source line", share: 50, added: "Dec 17" },
  { version: 1, note: "From the code", share: 50, added: "Dec 17" },
];

describe("the prompts page's forms", () => {
  it("shows each version with its note and a field for its share", () => {
    const markup = renderToStaticMarkup(
      <SplitForm versions={VERSIONS} askPassword={false} />,
    );
    expect(markup).toContain("End with a source line");
    expect(markup).toMatch(/name="share-2"[^>]*value="50"/);
    expect(markup).toMatch(/name="share-1"[^>]*value="50"/);
  });

  it("takes only a whole number from 0 to 100 as a share", () => {
    const markup = renderToStaticMarkup(
      <SplitForm versions={VERSIONS} askPassword={false} />,
    );
    for (const { version } of VERSIONS) {
      const input = markup.match(
        new RegExp(`<input[^>]*name="share-${version}"[^>]*>`),
      )?.[0];
      expect(input).toContain('type="number"');
      expect(input).toContain('min="0"');
      expect(input).toContain('max="100"');
      expect(input).toContain('step="1"');
      expect(input).toContain(
        `aria-label="Share of version ${version}, in percent"`,
      );
    }
  });

  it("starts a new version from the newest text", () => {
    expect(
      renderToStaticMarkup(
        <VersionForm text="Be brief." askPassword={false} />,
      ),
    ).toContain("Be brief.</textarea>");
  });

  it("asks for the password only where one is needed", () => {
    for (const askPassword of [true, false]) {
      for (const form of [
        <SplitForm key="s" versions={VERSIONS} askPassword={askPassword} />,
        <VersionForm key="v" text="" askPassword={askPassword} />,
      ]) {
        expect(renderToStaticMarkup(form).includes('type="password"')).toBe(
          askPassword,
        );
      }
    }
  });
});
