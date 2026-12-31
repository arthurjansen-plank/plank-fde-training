import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Markdown } from "@/components/markdown";
import { SiteHeader } from "@/components/site-header";
import { getPolicy, listPolicies } from "@/lib/policies";

// Every policy is prerendered at build time. For any other slug,
// "navigation" makes the first request wait for the whole page instead of
// streaming a shell first, so notFound() can still answer with a 404 status.
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  const policies = await listPolicies();
  return policies.map((policy) => ({ slug: policy.slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/policies/[slug]">): Promise<Metadata> {
  const policy = await getPolicy((await params).slug);
  if (!policy) return { title: "Policy not found" };
  return { title: policy.title, description: policy.summary };
}

const DATE = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeZone: "UTC",
});

export default async function PolicyPage({
  params,
}: PageProps<"/policies/[slug]">) {
  const policy = await getPolicy((await params).slug);
  if (!policy) notFound();

  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader account={false} />

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-12">
        <div className="space-y-3">
          <Link
            href="/policies"
            className="text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            ← All policies
          </Link>
          <h1 className="text-3xl font-semibold tracking-tight">
            {policy.title}
          </h1>
          <p className="text-lg text-muted-foreground">{policy.summary}</p>
          <p className="text-sm text-muted-foreground">
            Owner: {policy.owner} · Updated{" "}
            <time dateTime={policy.updated}>
              {DATE.format(new Date(policy.updated))}
            </time>
          </p>
        </div>

        <article>
          <Markdown>{policy.body}</Markdown>
        </article>
      </main>
    </div>
  );
}
