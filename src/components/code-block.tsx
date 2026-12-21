"use client";

import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";

// Copies the text and says whether it worked. The clipboard is missing on a
// plain http page, and writeText may be refused: neither one throws here.
export async function copyText(
  text: string,
  clipboard?: Pick<Clipboard, "writeText">,
): Promise<boolean> {
  if (!clipboard) return false;
  try {
    await clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// The button's label for the last copy's result: null before any copy.
export function copyLabel(result: boolean | null): string {
  if (result === null) return "Copy";
  return result ? "Copied" : "Copy failed";
}

// A code block in a chat reply or a policy: the highlighted code, its
// language, and a button that copies the code as plain text.
export function CodeBlock({
  language,
  children,
}: {
  language?: string;
  children: React.ReactNode;
}) {
  const pre = useRef<HTMLPreElement>(null);
  const [result, setResult] = useState<boolean | null>(null);

  async function copy() {
    const text = pre.current?.textContent ?? "";
    setResult(await copyText(text, navigator.clipboard));
    setTimeout(() => setResult(null), 1500);
  }

  return (
    <div className="overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900">
      <div className="flex items-center justify-between bg-zinc-800 px-3 py-1.5 text-xs text-zinc-400">
        <span>{language ?? "code"}</span>
        <Button
          type="button"
          size="xs"
          variant="secondary"
          onClick={copy}
          aria-label="Copy code"
        >
          {copyLabel(result)}
        </Button>
      </div>
      <pre
        ref={pre}
        className="overflow-x-auto p-3 font-mono text-sm leading-6 text-zinc-100 [&_code]:bg-transparent [&_code]:p-0"
      >
        {children}
      </pre>
    </div>
  );
}
