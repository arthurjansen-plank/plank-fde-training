// A small seeded random generator for property tests. The same seed gives
// the same inputs on every run, so a failure can always be reproduced: the
// failing test names its seed and case number.

export type Random = {
  next(): number;
  int(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
  bool(): boolean;
  text(maxLength: number): string;
};

// Characters that tend to break text handling: Unicode spaces that trim()
// removes (no-break space, BOM, line separator), an emoji made of two
// UTF-16 units, accents, quotes, angle brackets and control-ish whitespace.
const ALPHABET = [
  ..."abcXYZ019 -_.,'\"<>&/",
  "\t",
  "\n",
  "\r",
  " ",
  "﻿",
  " ",
  "é",
  "ç",
  "🚀",
];

export function random(seed: number): Random {
  // mulberry32: tiny, fast and good enough for test inputs.
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number) =>
    min + Math.floor(next() * (max - min + 1));
  const pick = <T>(items: readonly T[]): T => items[int(0, items.length - 1)];

  return {
    next,
    int,
    pick,
    bool: () => next() < 0.5,
    text(maxLength) {
      const length = int(0, maxLength);
      let text = "";
      for (let i = 0; i < length; i++) text += pick(ALPHABET);
      return text;
    },
  };
}
