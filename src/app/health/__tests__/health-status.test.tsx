import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { Health } from "@/lib/health";

import { HealthStatus } from "../health-status";

const BASE = "https://workbot.example.com";
const CHECKED_AT = "2026-12-08T14:32:20.000Z";

function health(up: boolean): Health {
  return {
    body: {
      status: up ? "ok" : "error",
      commit: "ec18923",
      database: up ? "ok" : "unreachable",
    },
    httpStatus: up ? 200 : 503,
    databaseMs: 12,
    environment: "production",
  };
}

const render = (up: boolean) =>
  renderToStaticMarkup(
    <HealthStatus health={health(up)} baseUrl={BASE} checkedAt={CHECKED_AT} />,
  );

describe("HealthStatus", () => {
  it("all up: a green banner with 200, the database time and the commit", () => {
    const html = render(true);
    expect(html).toContain('data-state="up"');
    expect(html).toContain("All systems operational");
    expect(html).toContain("200 OK");
    expect(html).toContain("12 ms");
    expect(html).toContain("ec18923");
    expect(html).toContain("Checked at 14:32:20 UTC");
    expect(html).not.toContain("Database unreachable");
  });

  it("database down: a red banner with 503, and no response time", () => {
    const html = render(false);
    expect(html).toContain('data-state="down"');
    expect(html).toContain("Database unreachable");
    expect(html).toContain("503");
    expect(html).not.toContain("12 ms");
    expect(html).not.toContain("All systems operational");
    // The app itself still answered, so its card stays up.
    expect(html).toMatch(/data-card="App"[\s\S]*?Up</);
  });

  it("shows the terminal commands for this very address, and the JSON curl gets", () => {
    const html = render(true);
    expect(html).toContain("npm run health");
    expect(html).toContain(`npm run health -- --url ${BASE}`);
    expect(html).toContain(`curl -s ${BASE}/api/health`);
    expect(html).toContain(
      JSON.stringify(health(true).body).replaceAll('"', "&quot;"),
    );
  });
});
