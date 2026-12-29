# Configuration

## Rule language

The rule table of `content/rules.json` can also be written as text: a line per rule, read in a diff by a person and
written by a model. `parseRules(text)` in `src/lib/rule-language.ts` gives the same `Rule` objects, and
`printRules(rules)` writes them back, a line each, in the same order. The rules still load from the JSON.

### Grammar

The grammar is in Ohm (`ohm-js`), in `src/lib/rule-language.ts`. Here it is in BNF.

**Terminals**: the keywords `rule on contact ticket invoice phone country company from email except route to when flag
total over`; the marks `:` `,` `"` `\` `-` `_` `+` `.` `#` `e` `E`; letters, digits, the newline and any other character.

**Non-terminals**: `<table>` (the start), `<rule>`, `<phone-rule>`, `<company-rule>`, `<route-rule>`, `<flag-rule>`,
`<strings>`, `<string>`, `<characters>`, `<character>`, `<name>`, `<name-chars>`, `<name-char>`, `<digits>`,
`<number>`, `<sign>`, `<fraction>`, `<exponent>`, `<exp-sign>`, `<comment>`.

**Productions**:

```bnf
<table>        ::= "" | <rule> <table>
<rule>         ::= <phone-rule> | <company-rule> | <route-rule> | <flag-rule>
<phone-rule>   ::= "rule" <name> "on" "contact" ":" "phone" "country" <digits>
<company-rule> ::= "rule" <name> "on" "contact" ":" "company" "from" "email"
                 | "rule" <name> "on" "contact" ":" "company" "from" "email" "except" <strings>
<route-rule>   ::= "rule" <name> "on" "ticket" ":" "route" "to" <name> "when" <strings>
<flag-rule>    ::= "rule" <name> "on" "invoice" ":" "flag" <name> "when" "total" "over" <number>

<strings>      ::= <string> | <string> "," <strings>
<string>       ::= '"' '"' | '"' <characters> '"'
<characters>   ::= <character> | <character> <characters>
<character>    ::= '\' '"' | '\' '\' | any character but '"', '\' and a newline

<name>         ::= <name-chars>, when they are not a keyword
<name-chars>   ::= <name-char> | <name-char> <name-chars>
<name-char>    ::= letter | digit | "-" | "_"

<digits>       ::= digit | digit <digits>
<number>       ::= <sign> <digits> <fraction> <exponent>
<sign>         ::= "" | "-"
<fraction>     ::= "" | "." <digits>
<exponent>     ::= "" | "e" <exp-sign> <digits> | "E" <exp-sign> <digits>
<exp-sign>     ::= "" | "+" | "-"

<comment>      ::= "#" followed by any characters up to the end of the line
```

- Spaces, newlines and comments may stand between the parts of a rule, never inside a word, a number or a string. A
  `#` inside a string is text.
- A keyword, a name or a number ends where no `<name-char>` follows: `country1` is not `country 1`.
- A blank text, or one with only comments, is no rules.

### One example per kind

```
rule contact-phone on contact: phone country 1
rule contact-company on contact: company from email except "gmail.com", "outlook.com"
rule route-finance on ticket: route to finance when "invoice", "payment"
rule invoice-finance-lead on invoice: flag finance_lead when total over 5000
```

### How an error reads

`parseRules` throws a `RuleSyntaxError` with `line`, `column` (both from 1) and a message that starts with them.

A text the grammar can't read says what it expected at the furthest point it reached. For a second line
`rule b on tikcet: route to finance when "y"`:

```
Line 2, column 11: expected "contact", "ticket", or "invoice"
```

A text it can read is then checked by `parseRules` of `src/lib/rules.ts`, as the JSON table is: a repeated id, an
unknown team, a word that is not all `a` to `z`, a bad country code. The error points at what was refused:

```
Line 2, column 6: Rule "p": the id is used twice
```

`printRules` throws instead of writing what can't be read back: an id, team or flag that is not a `<name>`, or a string
with a line break.
