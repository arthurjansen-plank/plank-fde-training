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
