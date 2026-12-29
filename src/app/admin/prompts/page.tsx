import type { Metadata } from "next";
import { Suspense } from "react";

import { config } from "@/lib/config";
import { formatFiledAt } from "@/lib/format";
import { SYSTEM, versions } from "@/lib/prompts";
import { customer } from "@/lib/customer";

import { SplitForm, VersionForm } from "./forms";

export const metadata: Metadata = {
  title: "Prompts",
};

// The versions of WorkBot's system prompt: how much of the chat each gets,
// and the form to add one.
export default function PromptsPage() {
  return (
    <div className="space-y-8">
      <div className="max-w-xl space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Prompts</h1>
        <p className="text-muted-foreground">
          The versions of {customer.assistant}&apos;s system prompt, and how
          much of the chat each one gets. A visitor always gets the same
          version.
        </p>
      </div>
      <Suspense
        fallback={
          <div
            className="h-48 animate-pulse rounded-xl bg-muted"
            aria-label="Loading the prompts"
          />
        }
      >
        <PromptsData />
      </Suspense>
    </div>
  );
}

// versions() awaits io(), so they are read on each request.
async function PromptsData() {
  const all = (await versions(SYSTEM)).reverse();
  const askPassword = config.isProduction;
  return (
    <>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight">{SYSTEM}</h2>
        {/* A new form once the saved split changes, so it never shows what was
            typed before as if it were saved. */}
        <SplitForm
          key={all.map((v) => `${v.version}:${v.share}`).join()}
          askPassword={askPassword}
          versions={all.map(({ version, note, share, createdAt }) => ({
            version,
            note,
            share,
            added: formatFiledAt(createdAt.toISOString()),
          }))}
        />
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight">Add a version</h2>
        {/* A new form, starting from the newest text, after each version. */}
        <VersionForm
          key={all[0].version}
          askPassword={askPassword}
          text={all[0].text}
        />
      </section>
    </>
  );
}
