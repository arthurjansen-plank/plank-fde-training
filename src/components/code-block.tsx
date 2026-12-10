"use client";

import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";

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
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(pre.current?.textContent ?? "");
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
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
          {copied ? "Copied" : "Copy"}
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
