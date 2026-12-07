import type { Metadata } from "next";
import Link from "next/link";

import { SiteHeader } from "@/components/site-header";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { listPolicies } from "@/lib/policies";

export const metadata: Metadata = {
  title: "Policies",
  description: "The company's policies, from expenses to travel.",
};

// listPolicies is cached, so this page is prerendered at build time.
export default async function PoliciesPage() {
  const policies = await listPolicies();

  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 py-12">
        <div className="space-y-1">
          <h1 className="text-3xl font-semibold tracking-tight">Policies</h1>
          <p className="text-muted-foreground">
            How we work: what the company pays for, expects and protects.
          </p>
        </div>

        <ul className="grid gap-4 sm:grid-cols-2">
          {policies.map((policy) => (
            <li key={policy.slug}>
              <Link
                href={`/policies/${policy.slug}`}
                className="block h-full rounded-xl transition-colors hover:bg-muted/50"
              >
                <Card className="h-full bg-transparent">
                  <CardHeader>
                    <CardTitle>{policy.title}</CardTitle>
                    <CardDescription>{policy.summary}</CardDescription>
                    <p className="pt-2 text-xs text-muted-foreground">
                      Owner: {policy.owner}
                    </p>
                  </CardHeader>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
