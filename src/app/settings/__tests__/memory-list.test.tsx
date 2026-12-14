import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { Memory } from "@/lib/memory";

import { MemoryList } from "../memory-list";

const memory = (kind: Memory["kind"], text: string, day = 10): Memory => ({
  id: crypto.randomUUID(),
  kind,
  text,
  createdAt: new Date(Date.UTC(2026, 11, day)),
});

describe("MemoryList", () => {
  it("shows an empty state when WorkBot remembers nothing", () => {
    const markup = renderToStaticMarkup(<MemoryList memories={[]} />);
    expect(markup).toContain("Nothing yet");
    expect(markup).not.toContain("Forget all");
  });

  it("groups the memories by kind, in a fixed order, with a count", () => {
    const markup = renderToStaticMarkup(
      <MemoryList
        memories={[
          memory("case", "The person is chasing a laptop refund."),
          memory("entity", "The person works on the Finance team.", 9),
          memory("preference", "The person wants short answers."),
          memory("preference", "The person likes bullet points."),
        ]}
      />,
    );
    const order = ["Preferences", "Entities", "Cases"].map((t) =>
      markup.indexOf(t),
    );
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(markup).toContain("The person works on the Finance team.");
    expect(markup).toContain("Dec 9");
    const preferences = markup.slice(
      markup.indexOf('data-kind="preference"'),
      markup.indexOf('data-kind="entity"'),
    );
    expect(preferences).toContain(">2<");
  });

  it("leaves out a kind with no memories", () => {
    const markup = renderToStaticMarkup(
      <MemoryList memories={[memory("entity", "The person is on Finance.")]} />,
    );
    expect(markup).toContain("Entities");
    expect(markup).not.toContain("Preferences");
    expect(markup).not.toContain("Cases");
  });

  it("has a Forget button per memory and one Forget all, each a form", () => {
    const markup = renderToStaticMarkup(
      <MemoryList
        memories={[
          memory("entity", "The person is on Finance."),
          memory("case", "The person needs a badge."),
        ]}
      />,
    );
    expect(markup.match(/>Forget</g)).toHaveLength(2);
    expect(markup).toContain('aria-label="Forget: The person is on Finance."');
    expect(markup).toContain("Forget all");
    expect(markup.match(/<form/g)).toHaveLength(3);
  });
});
