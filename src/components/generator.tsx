"use client";

import { useUIStream } from "@json-render/react";
import { type FormEvent, useState } from "react";

import { GeneratedUI } from "@/components/generated-ui";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

// The page generator on /dashboards: a description, three examples, and the
// page WorkBot builds below them, drawn while its JSON streams from
// /api/generate. Once a page is on screen, a new description edits it: the
// page goes back with the request, so the model changes it instead of
// starting over. An example or "New page" starts a fresh page.

export const EXAMPLES = [
  {
    label: "Operations dashboard",
    prompt:
      "An operations dashboard: the total and open requests as KPI cards, requests by team as a bar chart, requests by priority as a pie chart, and a table of the latest requests.",
  },
  {
    label: "Intake form",
    prompt:
      "A form to file a new work request: title, details, team and priority, with a button that submits it.",
  },
  {
    label: "Timeline of requests",
    prompt:
      "A timeline of the latest requests, newest first, each with its team and status.",
  },
] as const;

export function Generator() {
  const [prompt, setPrompt] = useState("");
  // A fresh page gets a fresh GeneratedUI, with its own state.
  const [page, setPage] = useState(0);
  const { spec, isStreaming, error, send, clear } = useUIStream({
    api: "/api/generate",
  });
  const hasPage = Boolean(spec?.root);

  const generate = (text: string, edit: boolean) => {
    const trimmed = text.trim();
    if (!trimmed || isStreaming) return;
    if (edit && spec?.root) {
      setPrompt("");
      void send(trimmed, { previousSpec: spec });
    } else {
      setPrompt(trimmed);
      setPage((n) => n + 1);
      void send(trimmed);
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    generate(prompt, hasPage);
  };

  const newPage = () => {
    clear();
    setPrompt("");
    setPage((n) => n + 1);
  };

  const elements = Object.keys(spec?.elements ?? {}).length;

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <Textarea
          aria-label="Describe a page"
          placeholder={
            hasPage
              ? "Describe a change, such as add a pie chart of requests by priority"
              : "Describe a page, such as open requests by team and the latest requests"
          }
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              generate(prompt, hasPage);
            }
          }}
          className="min-h-20"
        />
        <div className="flex flex-wrap items-center gap-2">
          {EXAMPLES.map((example) => (
            <Button
              key={example.label}
              type="button"
              variant="outline"
              size="sm"
              disabled={isStreaming}
              onClick={() => generate(example.prompt, false)}
            >
              {example.label}
            </Button>
          ))}
          {hasPage && (
            <Button
              type="button"
              variant="ghost"
              className="ml-auto"
              disabled={isStreaming}
              onClick={newPage}
            >
              New page
            </Button>
          )}
          <Button
            type="submit"
            className={hasPage ? undefined : "ml-auto"}
            disabled={isStreaming || !prompt.trim()}
          >
            {isStreaming ? "Generating…" : hasPage ? "Update page" : "Generate"}
          </Button>
        </div>
      </form>

      {isStreaming && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <span className="size-2 animate-pulse rounded-full bg-emerald-500" />
          Building the page… {elements} elements so far
        </p>
      )}

      {error && (
        <Alert variant="destructive">
          <AlertTitle>The page could not be generated</AlertTitle>
          <AlertDescription>
            {/* useUIStream shows a failed body's error: the 429's is RATE_LIMITED
                in api/generate/types.ts (the test holds the two together). */}
            {error.message === "Too many requests"
              ? "Too many pages for now. Try again in a minute."
              : error.message}
          </AlertDescription>
        </Alert>
      )}

      {isStreaming && elements === 0 && (
        <div className="flex flex-col gap-4" aria-busy="true">
          <div className="h-8 w-1/3 animate-pulse rounded bg-muted" />
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-xl bg-muted" />
            ))}
          </div>
          <div className="h-48 animate-pulse rounded-xl bg-muted" />
        </div>
      )}

      <GeneratedUI key={page} spec={spec} loading={isStreaming} />
    </div>
  );
}
