"use client"; // Error boundaries must be Client Components.

import Link from "next/link";
import { useEffect } from "react";

import { Button, buttonVariants } from "@/components/ui/button";

type ErrorProps = {
  error: unknown;
  retry: () => void;
};

// The app's error boundary: shown instead of a page that throws while it
// renders, such as when the database is down. The root layout (header,
// footer) stays. Unknown URLs still get src/app/not-found.tsx.
//
// It never shows error.message: in production, errors from Server Components
// arrive with a generic message and a digest, the id that matches the full
// error in the server logs. The digest is what someone should report.
export default function ErrorBoundary({ error, retry }: ErrorProps) {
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
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-start justify-center gap-6 px-6 py-24">
      <p className="text-sm font-medium text-muted-foreground">Error</p>
      <h1 className="text-4xl font-semibold tracking-tight">
        Something went wrong
      </h1>
      <p className="max-w-xl text-lg text-muted-foreground">
        This page couldn&apos;t load. It may be a short outage: try again in a
        moment, or go back to the start.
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
  );
}
