import { describe, expect, it } from "vitest";

import { getPolicy, listPolicies, type Policy } from "@/lib/policies";
import { TEAM_LABELS } from "@/lib/request-model";
import { appRoutes, routeFor } from "@/test/app-routes";

// The rules in content/policies/CLAUDE.md, checked on every real policy, so
// a new policy that breaks one fails here instead of on the live site.

async function allPolicies(): Promise<Policy[]> {
  const list = await listPolicies();
  return Promise.all(list.map(async ({ slug }) => (await getPolicy(slug))!));
}

// Markdown links: [text](target).
const links = (body: string) =>
  [...body.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)].map((m) => m[1]);

describe("every policy in content/policies/", () => {
  it("links only to pages that exist (no dead links between policies)", async () => {
    const routes = appRoutes();
    const slugs = new Set((await listPolicies()).map((p) => p.slug));
    for (const policy of await allPolicies()) {
      for (const target of links(policy.body)) {
        if (!target.startsWith("/")) continue;
        expect(
          routeFor(target, routes),
          `${policy.slug} → ${target}`,
        ).toBeDefined();
        const slug = target.match(/^\/policies\/([^/?#]+)/)?.[1];
        if (slug) expect(slugs, `${policy.slug} → ${target}`).toContain(slug);
      }
    }
  });

  it("sends people only to teams that exist on the intake form", async () => {
    const teams = new Set(Object.values(TEAM_LABELS));
    for (const policy of await allPolicies()) {
      for (const m of policy.body.matchAll(/\*\*([A-Z][\w ]*)\*\* team/g)) {
        expect(teams, `${policy.slug} names the ${m[1]} team`).toContain(m[1]);
      }
    }
  });

  it("starts its sections at ##: the page title is the only #", async () => {
    for (const policy of await allPolicies()) {
      expect(policy.body, policy.slug).not.toMatch(/^# /m);
      expect(policy.body, policy.slug).toMatch(/^## /m);
    }
  });

  it("was not last updated in the future", async () => {
    // The schema already rejects impossible days such as 2026-02-30.
    const today = new Date().toISOString().slice(0, 10);
    for (const policy of await allPolicies()) {
      expect(policy.updated <= today, `${policy.slug}: ${policy.updated}`).toBe(
        true,
      );
    }
  });

  it("has a title and a one-sentence summary unique to it", async () => {
    const policies = await listPolicies();
    const titles = policies.map((p) => p.title.toLowerCase());
    expect(new Set(titles).size).toBe(titles.length);
    for (const { slug, summary } of policies) {
      expect(summary.length, slug).toBeLessThanOrEqual(160);
      expect(summary, slug).toMatch(/[.!?]$/);
      // One sentence: no full stop followed by a new sentence inside it.
      expect(summary, slug).not.toMatch(/[.!?]\s+[A-Z]/);
    }
  });
});
