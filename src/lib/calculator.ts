// Exact arithmetic for WorkBot's calculator tool. A model guesses at long
// sums; this parses the expression and computes it.
//
// A recursive-descent parser: one function per precedence level, each
// calling the next, tightest last:
//   expression = term (("+" | "-") term)*
//   term       = unary (("*" | "/" | "%") unary)*
//   unary      = ("-" | "+") unary | power
//   power      = primary ("^" unary)?        (right-associative: 2^3^2 = 2^9)
//   primary    = number | "(" expression ")"
// So -2^2 is -(2^2) = -4, as in maths.

export class CalculatorError extends Error {}

// The parser recurses once per parenthesis or sign; without a limit a long
// enough run of them overflows the stack.
const MAX_DEPTH = 100;

type Token = { kind: "number"; value: number } | { kind: "op"; value: string };

const OPERATORS = new Set(["+", "-", "*", "/", "%", "^", "(", ")"]);

export function tokenize(expression: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < expression.length) {
    const char = expression[i];
    if (/\s/.test(char)) {
      i += 1;
    } else if (OPERATORS.has(char)) {
      tokens.push({ kind: "op", value: char });
      i += 1;
    } else {
      const number = /^(\d+(\.\d*)?|\.\d+)/.exec(expression.slice(i));
      if (!number) {
        throw new CalculatorError(
          `Can't read "${char}" at position ${i + 1}. Use numbers, + - * / % ^ and parentheses only.`,
        );
      }
      tokens.push({ kind: "number", value: Number(number[0]) });
      i += number[0].length;
    }
  }
  return tokens;
}

export function evaluate(expression: string): number {
  const tokens = tokenize(expression);
  if (tokens.length === 0) {
    throw new CalculatorError("The expression is empty.");
  }
  let position = 0;
  let depth = 0;

  const peek = () => tokens[position];
  const isOp = (value: string) => {
    const token = peek();
    return token?.kind === "op" && token.value === value;
  };

  // Parses one level further in. A throw ends the whole evaluation, so the
  // count needs no repair then.
  function nested(parse: () => number): number {
    if (depth === MAX_DEPTH) {
      throw new CalculatorError(
        `The expression is nested too deeply (more than ${MAX_DEPTH} levels of parentheses or signs).`,
      );
    }
    depth += 1;
    const value = parse();
    depth -= 1;
    return value;
  }

  function parseExpression(): number {
    let value = parseTerm();
    while (isOp("+") || isOp("-")) {
      const op = (tokens[position++] as { value: string }).value;
      const right = parseTerm();
      value = op === "+" ? value + right : value - right;
    }
    return value;
  }

  function parseTerm(): number {
    let value = parseUnary();
    while (isOp("*") || isOp("/") || isOp("%")) {
      const op = (tokens[position++] as { value: string }).value;
      const right = parseUnary();
      value =
        op === "*" ? value * right : op === "/" ? value / right : value % right;
    }
    return value;
  }

  function parseUnary(): number {
    if (isOp("-")) {
      position += 1;
      return -nested(parseUnary);
    }
    if (isOp("+")) {
      position += 1;
      return nested(parseUnary);
    }
    return parsePower();
  }

  function parsePower(): number {
    const base = parsePrimary();
    if (isOp("^")) {
      position += 1;
      return base ** parseUnary();
    }
    return base;
  }

  function parsePrimary(): number {
    const token = peek();
    if (token === undefined) {
      throw new CalculatorError("The expression ends too early.");
    }
    if (token.kind === "number") {
      position += 1;
      return token.value;
    }
    if (token.value === "(") {
      position += 1;
      const value = nested(parseExpression);
      if (!isOp(")")) {
        throw new CalculatorError("A parenthesis is never closed.");
      }
      position += 1;
      return value;
    }
    throw new CalculatorError(
      `Unexpected "${token.value}" at token ${position + 1}.`,
    );
  }

  const result = parseExpression();
  if (position < tokens.length) {
    const extra = tokens[position];
    throw new CalculatorError(
      `Unexpected "${extra.value}" after a complete expression.`,
    );
  }
  if (!Number.isFinite(result)) {
    throw new CalculatorError(
      "The result is not a finite number (division by zero, or too large).",
    );
  }
  return result;
}

// The result as text, without float noise: 0.1 + 0.2 gives "0.3".
export function formatNumber(value: number): string {
  return String(Number(value.toPrecision(15)));
}
