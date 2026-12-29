import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { TEAMS } from "@/lib/customer";
import { type RequestFilters as Filters, STATUSES } from "@/lib/request-model";
import { parseRequestFilters } from "@/lib/requests";
import { random } from "@/test/random";

import { RequestFilters, requestsHref } from "../request-filters";

// The filters live in the address, so the address and the filters must
// convert into each other without loss, and no address may break the page.

const ALL_FILTERS: Filters[] = [undefined, ...TEAMS].flatMap((team) =>
  [undefined, ...STATUSES].map((status) => ({ team, status })),
);

// What Next.js hands a page as searchParams: repeated keys become arrays.
function searchParamsOf(href: string): Record<string, string | string[]> {
  const params = new URL(href, "http://workbot.test").searchParams;
  const out: Record<string, string | string[]> = {};
  for (const key of new Set(params.keys())) {
    const values = params.getAll(key);
    out[key] = values.length === 1 ? values[0] : values;
  }
  return out;
}

describe("filters and the address", () => {
  it("all 16 filter combinations survive a round trip through the URL", () => {
    expect(ALL_FILTERS).toHaveLength(16);
    for (const filters of ALL_FILTERS) {
      const href = requestsHref(filters);
      expect(parseRequestFilters(searchParamsOf(href)), href).toEqual(filters);
    }
  });

  it("gives each combination its own address", () => {
    const hrefs = new Set(ALL_FILTERS.map(requestsHref));
    expect(hrefs.size).toBe(16);
  });

  it("turns any hostile query into one of the 16 lists, without throwing (1000 cases)", () => {
    const r = random(404);
    const canonical = new Set(ALL_FILTERS.map(requestsHref));
    const keys = ["team", "status", "Team", "__proto__", "constructor", "x"];
    const values = [
      ...TEAMS,
      ...STATUSES,
      "",
      "FINANCE",
      " finance",
      "finance%00",
      "../../etc/passwd",
      "<script>",
      "in progress",
      "done\u0000",
    ];
    for (let i = 0; i < 1000; i++) {
      const params = new URLSearchParams();
      for (let k = r.int(0, 5); k > 0; k--) {
        params.append(r.pick(keys), r.bool() ? r.pick(values) : r.text(6));
      }
      const href = `/requests?${params}`;
      const filters = parseRequestFilters(searchParamsOf(href));
      expect(canonical.has(requestsHref(filters)), `case ${i}: ${href}`).toBe(
        true,
      );
      // Nothing outside the schema leaks into the filters object.
      expect(
        Object.keys(filters).every((k) => k === "team" || k === "status"),
      ).toBe(true);
    }
  });

  it("uses the first value when a key repeats, like a shared link would", () => {
    const filters = parseRequestFilters(
      searchParamsOf("/requests?team=finance&team=support&status=done"),
    );
    expect(filters).toEqual({ team: "finance", status: "done" });
  });
});

describe("RequestFilters, for every combination", () => {
  it("marks exactly one link per row as current, the one for this address", () => {
    for (const filters of ALL_FILTERS) {
      const markup = renderToStaticMarkup(<RequestFilters filters={filters} />);
      const current = [
        ...markup.matchAll(/<a [^>]*aria-current="page"[^>]*>/g),
      ].map((m) => m[0].match(/href="([^"]*)"/)![1].replaceAll("&amp;", "&"));
      expect(current, JSON.stringify(filters)).toHaveLength(2);
      // Both current links point at the list being shown.
      for (const href of current) expect(href).toBe(requestsHref(filters));
    }
  });

  it("never links to an address that would lose the other filter", () => {
    for (const filters of ALL_FILTERS) {
      const markup = renderToStaticMarkup(<RequestFilters filters={filters} />);
      const hrefs = [...markup.matchAll(/href="([^"]*)"/g)].map((m) =>
        parseRequestFilters(searchParamsOf(m[1].replaceAll("&amp;", "&"))),
      );
      // A team link keeps the status, and a status link keeps the team.
      for (const target of hrefs) {
        expect(
          target.team === filters.team || target.status === filters.status,
        ).toBe(true);
      }
    }
  });
});
