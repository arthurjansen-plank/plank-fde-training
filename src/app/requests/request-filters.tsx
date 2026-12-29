import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import {
  STATUS_LABELS,
  STATUSES,
  type RequestFilters as Filters,
} from "@/lib/request-model";
import { TEAM_LABELS, TEAMS } from "@/lib/customer";

// Filter links above the requests list on /requests. Each link is a plain
// address (?team=&status=), so a filtered list can be shared or reloaded.

export function requestsHref(filters: Filters): string {
  const query = new URLSearchParams();
  if (filters.team) query.set("team", filters.team);
  if (filters.status) query.set("status", filters.status);
  const search = query.toString();
  return search ? `/requests?${search}` : "/requests";
}

type Option = { label: string; filters: Filters; active: boolean };

function FilterRow({ label, options }: { label: string; options: Option[] }) {
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-2">
      <span className="w-14 text-sm text-muted-foreground">{label}</span>
      {options.map((option) => (
        <Link
          key={option.label}
          href={requestsHref(option.filters)}
          aria-current={option.active ? "page" : undefined}
          className={buttonVariants({
            variant: option.active ? "default" : "outline",
            size: "sm",
          })}
        >
          {option.label}
        </Link>
      ))}
    </nav>
  );
}

export function RequestFilters({ filters }: { filters: Filters }) {
  const teams: Option[] = [
    {
      label: "All teams",
      filters: { ...filters, team: undefined },
      active: !filters.team,
    },
    ...TEAMS.map((team) => ({
      label: TEAM_LABELS[team],
      filters: { ...filters, team },
      active: filters.team === team,
    })),
  ];

  const statuses: Option[] = [
    {
      label: "All statuses",
      filters: { ...filters, status: undefined },
      active: !filters.status,
    },
    ...STATUSES.map((status) => ({
      label: STATUS_LABELS[status],
      filters: { ...filters, status },
      active: filters.status === status,
    })),
  ];

  return (
    <div className="space-y-2">
      <FilterRow label="Team" options={teams} />
      <FilterRow label="Status" options={statuses} />
    </div>
  );
}
