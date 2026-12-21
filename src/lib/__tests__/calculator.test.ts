import { describe, expect, it } from "vitest";

import { CalculatorError, evaluate, formatNumber } from "@/lib/calculator";

describe("evaluate", () => {
  it.each([
    ["1234 * 5678", 7006652],
    ["2 + 3 * 4", 14],
    ["(2 + 3) * 4", 20],
    ["10 - 4 - 3", 3],
    ["100 / 10 / 2", 5],
    ["17 % 5", 2],
    ["2 ^ 3 ^ 2", 512],
    ["-2 ^ 2", -4],
    ["(-2) ^ 2", 4],
    ["2 * -3", -6],
    ["--5", 5],
    ["1.5 + .5", 2],
    ["2 ^ -1", 0.5],
    ["(1200 - 150) * 0.2", 210],
    ["  ((7))  ", 7],
  ])("%s = %s", (expression, expected) => {
    expect(evaluate(expression)).toBeCloseTo(expected, 10);
  });

  it.each([
    ["", "empty"],
    ["2 +", "ends too early"],
    ["(1 + 2", "never closed"],
    ["1 + 2)", "after a complete expression"],
    ["2 3", "after a complete expression"],
    ["* 2", 'Unexpected "*"'],
    ["2 + x", 'Can\'t read "x" at position 5'],
    ["Math.max(1)", "Can't read"],
    ["1e3", "Can't read"],
    ["1 / 0", "not a finite number"],
    ["0 / 0", "not a finite number"],
    ["10 ^ 400", "not a finite number"],
  ])("refuses %j (%s)", (expression, message) => {
    expect(() => evaluate(expression)).toThrow(CalculatorError);
    expect(() => evaluate(expression)).toThrow(message);
  });

  const nest = (levels: number) =>
    "(".repeat(levels) + "1" + ")".repeat(levels);

  it("refuses an expression nested too deeply", () => {
    expect(() => evaluate(nest(20000))).toThrow(CalculatorError);
    expect(() => evaluate(nest(101))).toThrow("nested too deeply");
    expect(() => evaluate("-".repeat(20000) + "1")).toThrow(CalculatorError);
  });

  it("allows nesting up to 100 levels", () => {
    expect(evaluate(nest(50))).toBe(1);
    expect(evaluate(nest(100))).toBe(1);
    expect(evaluate("-".repeat(100) + "1")).toBe(1);
    expect(evaluate(Array(200).fill("(-1)").join("+"))).toBe(-200);
  });
});

describe("formatNumber", () => {
  it("drops float noise", () => {
    expect(formatNumber(0.1 + 0.2)).toBe("0.3");
    expect(formatNumber(7006652)).toBe("7006652");
  });
});
