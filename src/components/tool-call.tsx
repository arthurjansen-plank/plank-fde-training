import { type DynamicToolUIPart, getToolName, type ToolUIPart } from "ai";

import { formatValue, isRunning, toolLabel } from "@/lib/chat-ui";

// One tool call in a reply: its name and state on a line, and the input and
// the output (or the error) in a panel that opens on a click.
export function ToolCall({ part }: { part: ToolUIPart | DynamicToolUIPart }) {
  const name = getToolName(part);
  const failed = part.state === "output-error";
  const denied = part.state === "output-denied";
  return (
    <details
      className={`group rounded-lg border text-sm ${failed ? "border-red-200" : ""}`}
      data-state={part.state}
    >
      <summary
        className={`flex cursor-pointer list-none items-center gap-2 rounded-lg px-3 py-2 ${failed ? "bg-red-50 text-red-700" : "bg-muted/50"}`}
      >
        {isRunning(part.state) ? (
          <span
            aria-hidden
            className="size-3.5 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-900"
          />
        ) : (
          <span aria-hidden>{failed ? "✕" : denied ? "–" : "✓"}</span>
        )}
        <span className="font-mono font-medium">{name}</span>
        <span className="ml-auto text-muted-foreground">
          {toolLabel(name, part.state)}
          <span className="ml-1 inline-block transition-transform group-open:rotate-180">
            ▾
          </span>
        </span>
      </summary>
      <dl className="grid grid-cols-[4.5rem_1fr] gap-x-3 gap-y-2 border-t px-3 py-2">
        <dt className="text-muted-foreground">Input</dt>
        <dd>
          <pre className="font-mono text-xs whitespace-pre-wrap">
            {formatValue(part.input)}
          </pre>
        </dd>
        {part.state === "output-available" && (
          <>
            <dt className="text-muted-foreground">Output</dt>
            <dd>
              <pre className="font-mono text-xs whitespace-pre-wrap">
                {formatValue(part.output)}
              </pre>
            </dd>
          </>
        )}
        {failed && (
          <>
            <dt className="text-muted-foreground">Error</dt>
            <dd className="text-red-700">{part.errorText}</dd>
          </>
        )}
      </dl>
    </details>
  );
}
