import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Read environment variables only through src/lib/env.ts.
  // Blocking `process` itself (global, import, require, or via a global
  // object) also catches aliases such as `const p = process; p.env`.
  // eval and new Function are blocked too. Lint is a guardrail, not a
  // sandbox: code written to dodge it is for code review to catch.
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/lib/env.ts"],
    rules: {
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
      "no-restricted-globals": [
        "error",
        {
          name: "process",
          message: "Import `env` from '@/lib/env' instead of using process.",
        },
      ],
      "no-restricted-imports": [
        "error",
        {
          paths: ["process", "node:process"].map((name) => ({
            name,
            message:
              "Import `env` from '@/lib/env' instead of importing process.",
          })),
        },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "MemberExpression[property.name='process']",
          message:
            "Import `env` from '@/lib/env' instead of reading process through another object.",
        },
        {
          // Global objects only with dot access (`window.location`), so
          // globalThis["process"], `const g = globalThis`, casts and
          // Reflect.get(globalThis, ...) cannot reach process.
          // `typeof window` checks stay allowed.
          selector:
            "Identifier[name=/^(globalThis|window|self|global)$/]:not(MemberExpression[computed=false] > Identifier.object, MemberExpression[computed=false] > Identifier.property, Property[computed=false][shorthand=false] > Identifier.key, UnaryExpression[operator='typeof'] > Identifier)",
          message:
            "Use global objects only with dot access (e.g. window.location). Import `env` from '@/lib/env' for environment variables.",
        },
        {
          // window.globalThis, globalThis.self, ... would reopen computed access.
          selector:
            "MemberExpression[object.name=/^(globalThis|window|self|global)$/][property.name=/^(globalThis|window|self|global)$/]",
          message: "Use one global object directly.",
        },
        {
          selector:
            "CallExpression[callee.name='require'][arguments.0.value=/^(node:)?process$/]",
          message:
            "Import `env` from '@/lib/env' instead of requiring process.",
        },
        {
          selector: "ImportExpression[source.value=/^(node:)?process$/]",
          message:
            "Import `env` from '@/lib/env' instead of importing process.",
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // The public site is its own workspace, linted by its own config.
    "site/**",
  ]),
]);

export default eslintConfig;
