import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Overview",
};

// The admin console's first page. The request counts come next.
export default function AdminOverviewPage() {
  return (
    <div className="space-y-1">
      <h1 className="text-3xl font-semibold tracking-tight">Overview</h1>
      <p className="text-muted-foreground">
        How much work is waiting, and what was filed last.
      </p>
    </div>
  );
}
