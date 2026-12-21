import { isValidElement, type ReactElement, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CodeBlock, copyLabel, copyText } from "@/components/code-block";
import { Button } from "@/components/ui/button";

// There is no DOM here, so the component is called as a function, with its one
// state value kept in this box between calls.
const state = vi.hoisted(() => ({ value: null as unknown }));

vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useRef: () => ({ current: { textContent: "npm test" } }),
  useState: () => [
    state.value,
    (next: unknown) => {
      state.value = next;
    },
  ],
}));

type Props = { children?: ReactNode; onClick?: () => Promise<void> };

function findButton(node: ReactNode): ReactElement<Props> | undefined {
  if (Array.isArray(node)) return node.map(findButton).find(Boolean);
  if (!isValidElement<Props>(node)) return undefined;
  return node.type === Button ? node : findButton(node.props.children);
}

function button() {
  return findButton(CodeBlock({ language: "sh", children: "npm test" }))!.props;
}

describe("CodeBlock copy", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    state.value = null;
  });

  it("copies, and says false instead of throwing", async () => {
    await expect(copyText("x", { writeText: async () => {} })).resolves.toBe(
      true,
    );
    await expect(copyText("x", undefined)).resolves.toBe(false);
    await expect(
      copyText("x", {
        writeText: () => Promise.reject(new Error("denied")),
      }),
    ).resolves.toBe(false);

    expect(copyLabel(true)).toBe("Copied");
    expect(copyLabel(false)).toBe("Copy failed");
    expect(copyLabel(null)).toBe("Copy");
  });

  it.each([
    ["Copied", { writeText: async () => {} }],
    ["Copy failed", undefined],
  ])("shows %s on the button for 1.5 s", async (label, clipboard) => {
    vi.useFakeTimers();
    vi.stubGlobal("navigator", { clipboard });
    expect(button().children).toBe("Copy");

    await button().onClick!();
    expect(button().children).toBe(label);

    vi.advanceTimersByTime(1499);
    expect(button().children).toBe(label);
    vi.advanceTimersByTime(1);
    expect(button().children).toBe("Copy");
  });
});
