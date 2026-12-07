import { SiteHeader } from "@/components/site-header";

import { AdminNav } from "./admin-nav";

// Every page under /admin shares this shell: the site header, then the side
// navigation next to the page.
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />

      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-6 py-8 md:flex-row">
        <aside className="shrink-0 md:w-52">
          <p className="mb-2 px-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Admin
          </p>
          <AdminNav />
        </aside>

        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}
