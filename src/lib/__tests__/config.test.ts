import { afterEach, describe, expect, it, vi } from "vitest";

// config is built once, when the module loads. Each test sets the
// environment variables first, then loads a fresh copy.
async function loadConfig(vars: Record<string, string | undefined>) {
  for (const [name, value] of Object.entries(vars)) vi.stubEnv(name, value);
  vi.resetModules();
  return (await import("@/lib/config")).config;
}

const NO_VERCEL = {
  VERCEL_ENV: undefined,
  VERCEL_GIT_COMMIT_SHA: undefined,
  VERCEL_TOKEN: undefined,
  VERCEL_PROJECT_ID: undefined,
  VERCEL_TEAM_ID: undefined,
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("config", () => {
  it("falls back to local values outside Vercel", async () => {
    const config = await loadConfig({ ...NO_VERCEL, NODE_ENV: "development" });
    expect(config.environment).toBe("development");
    expect(config.deployment.commit).toBe("local");
    expect(config.vercel).toBeNull();
  });

  it("reports the test environment when NODE_ENV is test", async () => {
    const config = await loadConfig({ ...NO_VERCEL, NODE_ENV: "test" });
    expect(config.environment).toBe("test");
  });

  it("reads the Vercel environment and shortens the commit to 7 characters", async () => {
    const config = await loadConfig({
      ...NO_VERCEL,
      VERCEL_ENV: "preview",
      VERCEL_GIT_COMMIT_SHA: "9955260abcdef0123456789",
    });
    expect(config.environment).toBe("preview");
    expect(config.deployment.commit).toBe("9955260");
  });

  it("ignores an unknown VERCEL_ENV", async () => {
    const config = await loadConfig({
      ...NO_VERCEL,
      VERCEL_ENV: "staging",
      NODE_ENV: "development",
    });
    expect(config.environment).toBe("development");
  });

  it("sets up the Vercel API only when the token and project are both set", async () => {
    const onlyToken = await loadConfig({ ...NO_VERCEL, VERCEL_TOKEN: "t" });
    expect(onlyToken.vercel).toBeNull();

    const both = await loadConfig({
      ...NO_VERCEL,
      VERCEL_TOKEN: "t",
      VERCEL_PROJECT_ID: "p",
    });
    expect(both.vercel).toEqual({ token: "t", projectId: "p", teamId: null });
  });
});

describe("config.database", () => {
  it("uses a Postgres server for a postgres:// or postgresql:// URL", async () => {
    for (const url of [
      "postgres://localhost/workbot",
      "postgresql://user@db.example.com:5432/workbot",
    ]) {
      const config = await loadConfig({ DATABASE_URL: url });
      expect(config.database).toEqual({ driver: "postgres", url });
    }
  });

  it("uses an in-memory Postgres for memory://", async () => {
    const config = await loadConfig({ DATABASE_URL: "memory://" });
    expect(config.database).toEqual({ driver: "pglite", dataDir: "memory://" });
  });

  it("keeps data in .data/pg without a URL, even with a .env pulled from Vercel", async () => {
    const config = await loadConfig({
      DATABASE_URL: undefined,
      VERCEL: undefined,
      VERCEL_ENV: "preview",
    });
    expect(config.database).toEqual({ driver: "pglite", dataDir: ".data/pg" });
  });

  it("falls back to memory on Vercel, whose disk is read-only", async () => {
    const config = await loadConfig({ DATABASE_URL: undefined, VERCEL: "1" });
    expect(config.database).toEqual({ driver: "pglite", dataDir: "memory://" });
  });

  it("refuses any other URL instead of guessing", async () => {
    await expect(
      loadConfig({ DATABASE_URL: "mysql://localhost/workbot" }),
    ).rejects.toThrow("DATABASE_URL must start with postgres://");
  });
});

describe("config.alerts", () => {
  it("alerts over 5 dollars a day, or the amount that is set", async () => {
    for (const [value, dollars] of [
      [undefined, 5],
      ["", 5],
      ["2.50", 2.5],
      ["0", 0],
    ] as const) {
      const config = await loadConfig({ ALERT_DAILY_DOLLARS: value });
      expect(config.alerts).toEqual({ dailyDollars: dollars });
    }
  });

  it("refuses what isn't an amount", async () => {
    for (const value of ["$5", "five", "-1", "Infinity"]) {
      await expect(loadConfig({ ALERT_DAILY_DOLLARS: value })).rejects.toThrow(
        "ALERT_DAILY_DOLLARS must be an amount",
      );
    }
  });
});

describe("config.secrets", () => {
  // 32 bytes, written in base64: what openssl rand -base64 32 prints.
  const KEY = Buffer.alloc(32, 7).toString("base64");

  it("is undefined when the keys are not set", async () => {
    const config = await loadConfig({
      SECRETS_KEY: undefined,
      SECRETS_KEY_PREVIOUS: undefined,
    });
    expect(config.secrets).toEqual({ key: undefined, previous: undefined });
  });

  it("reads each key as its 32 bytes", async () => {
    const config = await loadConfig({
      SECRETS_KEY: KEY,
      SECRETS_KEY_PREVIOUS: Buffer.alloc(32, 9).toString("base64"),
    });
    expect(config.secrets.key).toEqual(Buffer.alloc(32, 7));
    expect(config.secrets.previous).toEqual(Buffer.alloc(32, 9));
  });

  it.each([
    ["a password", "my-password-123"],
    ["16 bytes", Buffer.alloc(16, 7).toString("base64")],
    ["hex", Buffer.alloc(32, 7).toString("hex")],
  ])("refuses %s", async (_, value) => {
    await expect(loadConfig({ SECRETS_KEY: value })).rejects.toThrow(
      "SECRETS_KEY must be 32 bytes in base64",
    );
  });
});

describe("config.posthog", () => {
  it("is off without POSTHOG_KEY", async () => {
    const config = await loadConfig({ POSTHOG_KEY: undefined });
    expect(config.posthog).toBeNull();
  });

  it("sends to PostHog's US cloud with the key", async () => {
    const config = await loadConfig({ POSTHOG_KEY: "phc_example" });
    expect(config.posthog).toEqual({
      key: "phc_example",
      host: "https://us.i.posthog.com",
    });
  });
});

describe("config.ai.anthropicAuth", () => {
  it("is key by default, and login when ANTHROPIC_AUTH says so", async () => {
    expect(
      (await loadConfig({ ANTHROPIC_AUTH: undefined })).ai.anthropicAuth,
    ).toBe("key");
    expect((await loadConfig({ ANTHROPIC_AUTH: "" })).ai.anthropicAuth).toBe(
      "key",
    );
    expect(
      (await loadConfig({ ANTHROPIC_AUTH: "login" })).ai.anthropicAuth,
    ).toBe("login");
  });

  it("refuses any other value, naming the variable", async () => {
    await expect(loadConfig({ ANTHROPIC_AUTH: "oauth" })).rejects.toThrow(
      "ANTHROPIC_AUTH must be key or login",
    );
  });
});
