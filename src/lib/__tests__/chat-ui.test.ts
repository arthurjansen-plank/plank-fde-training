import { describe, expect, it } from "vitest";

import {
  formatValue,
  isNearBottom,
  isRunning,
  shouldSend,
  toolLabel,
} from "../chat-ui";

describe("toolLabel", () => {
  it("says what each Day 7 tool is doing while it runs", () => {
    expect(toolLabel("calculator", "input-available")).toBe("Calculating…");
    expect(toolLabel("read_url", "input-streaming")).toBe("Reading page…");
    expect(toolLabel("web_search", "input-available")).toBe(
      "Searching the web…",
    );
    expect(toolLabel("save_note", "input-available")).toBe("Saving note…");
    expect(toolLabel("new_tool", "input-available")).toBe("Running new_tool…");
  });

  it("says how it ended", () => {
    expect(toolLabel("calculator", "output-available")).toBe("Done");
    expect(toolLabel("calculator", "output-error")).toBe("Failed");
    expect(isRunning("input-streaming")).toBe(true);
    expect(isRunning("output-available")).toBe(false);
  });
});

describe("shouldSend", () => {
  const key = { key: "Enter", shiftKey: false, isComposing: false };
  it("sends on Enter only", () => {
    expect(shouldSend(key)).toBe(true);
    expect(shouldSend({ ...key, shiftKey: true })).toBe(false);
    expect(shouldSend({ ...key, isComposing: true })).toBe(false);
    expect(shouldSend({ ...key, key: "a" })).toBe(false);
  });
});

describe("isNearBottom", () => {
  it("follows within the margin, and stops when the reader scrolls up", () => {
    const box = { scrollHeight: 1000, clientHeight: 400 };
    expect(isNearBottom({ ...box, scrollTop: 600 })).toBe(true);
    expect(isNearBottom({ ...box, scrollTop: 560 })).toBe(true);
    expect(isNearBottom({ ...box, scrollTop: 300 })).toBe(false);
  });
});

describe("formatValue", () => {
  it("shows text as is and objects as indented JSON", () => {
    expect(formatValue("1 + 1 = 2")).toBe("1 + 1 = 2");
    expect(formatValue({ expression: "1 + 1" })).toBe(
      '{\n  "expression": "1 + 1"\n}',
    );
    expect(formatValue(undefined)).toBe("");
  });

  it("never throws on a value JSON can't write", () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    const bare: Record<string, unknown> = Object.create(null);
    bare.self = bare;

    expect(formatValue(BigInt(10))).toBe("10");
    expect(formatValue(circular)).toBe("[object Object]");
    // No prototype, so String() throws on it too.
    expect(formatValue(bare)).toBe("[object Object]");
    // JSON.stringify returns undefined here instead of throwing.
    expect(formatValue(Symbol("id"))).toBe("Symbol(id)");
  });
});
