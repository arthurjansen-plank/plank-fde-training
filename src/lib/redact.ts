// Replaces personal data and secrets in a text with labels, before it is kept.

const SECRET = /\bBearer\s+[\w.~+/=-]+|\b(?:sk-|ghp_|github_pat_|wb_)[\w-]+/gi;
const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;
const SSN = /\b\d{3}-\d{2}-\d{4}\b/g;
// A run of 7 or more digits with the separators a phone or a card is written
// with; not one glued to a word, as in an id.
const DIGIT_RUN =
  /(?<![\p{L}\d])(?:\+\s?)?(?:\((?=\d{1,4}\)))?\d(?:[ ().-]{0,3}\d){6,}/gu;

export function redact(text: string): string {
  return text
    .replace(SECRET, "[secret]")
    .replace(EMAIL, "[email]")
    .replace(SSN, "[ssn]")
    .replace(DIGIT_RUN, redactRun);
}

// The check digit every card number passes.
function luhn(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) digit = digit * 2 - (digit > 4 ? 9 : 0);
    sum += digit;
  }
  return sum % 10 === 0;
}

// A card may run on into other numbers ("4111 … 1111 123"), so every span of
// the run's groups is tried, the longest first; the rest is judged as phones.
function redactRun(run: string): string {
  const groups = [...run.matchAll(/\d+/g)];
  let out = "";
  let done = 0;
  for (let i = 0; i < groups.length; i++) {
    let digits = "";
    let last = -1;
    for (let j = i; j < groups.length; j++) {
      digits += groups[j][0];
      if (digits.length > 19) break;
      if (digits.length >= 13 && luhn(digits)) last = j;
    }
    if (last < 0) continue;
    out += phone(run.slice(done, groups[i].index)) + "[card]";
    done = groups[last].index + groups[last][0].length;
    i = last;
  }
  return out + phone(run.slice(done));
}

// A piece of a run as a phone, or as it was: too short, or as long as a card
// without being one (an order number), unless it starts as a call abroad.
function phone(piece: string): string {
  // From the first digit, or the "+" or "(" before it, to the last digit.
  const found = /(?:\+\s?)?\(?\d(?:[^]*\d)?/.exec(piece);
  if (!found) return piece;
  const [number] = found;
  const length = number.replace(/\D/g, "").length;
  const abroad = /^(?:\+|00)/.test(number);
  if (length < 7 || (length >= 13 && length <= 19 && !abroad)) return piece;
  return piece.replace(number, "[phone]");
}
