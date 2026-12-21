"use client"; // Error boundaries must be Client Components.

import Link from "next/link";
import { useEffect } from "react";

import { Button, buttonVariants } from "@/components/ui/button";

import "./globals.css";

type GlobalErrorProps = {
  error: unknown;
  retry: () => void;
};

// The last error boundary: it catches what error.tsx can't, an error thrown by
// the root layout. It replaces that layout, so it renders the whole document
// and imports the styles itself. A Client Component can't export metadata, so
// the title is an element.
//
// As in error.tsx, it never shows error.message, only the digest that matches
// the full error in the server logs.
export default function GlobalError({ error, retry }: GlobalErrorProps) {
  const digest =
    error instanceof Error &&
    "digest" in error &&
    typeof error.digest === "string"
      ? error.digest
      : undefined;

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <title>Something went wrong | WorkBot</title>
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-start justify-center gap-6 px-6 py-24">
          <p className="text-sm font-medium text-muted-foreground">Error</p>
          <h1 className="text-4xl font-semibold tracking-tight">
            Something went wrong
          </h1>
          <p className="max-w-xl text-lg text-muted-foreground">
            This page couldn&apos;t load. It may be a short outage: try again in
            a moment, or go back to the start.
          </p>
          {digest && (
            <p className="text-sm text-muted-foreground">
              Error reference: <code className="font-mono">{digest}</code>
            </p>
          )}
          <div className="flex gap-3">
            <Button size="lg" onClick={() => retry()}>
              Try again
            </Button>
            <Link
              href="/"
              className={buttonVariants({ size: "lg", variant: "outline" })}
            >
              Back to home
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
