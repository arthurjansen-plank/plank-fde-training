import type { Metadata } from "next";

import { Generator } from "@/components/generator";
import { SiteHeader } from "@/components/site-header";
import { customer } from "@/lib/customer";

export const metadata: Metadata = {
  title: "Dashboards",
  description: `Describe a page and ${customer.assistant} builds it from approved components and the live request numbers.`,
};

// Generated pages: a description in, a page built from the catalog
// (src/lib/catalog.ts) out, streamed from /api/generate.
export default function DashboardsPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-6 py-8">
        <header className="flex flex-col gap-1">
          <p className="text-sm font-medium text-muted-foreground">
            Generative UI
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">Dashboards</h1>
          <p className="text-muted-foreground">
            Describe a page. {customer.assistant} builds it from approved
            components and the live request numbers.
          </p>
        </header>
        <Generator />
      </main>
    </div>
  );
}
