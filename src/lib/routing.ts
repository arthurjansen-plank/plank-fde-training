import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModelV4 } from "@ai-sdk/provider";

import { type AnthropicAuth, config } from "@/lib/config";
import { chain, down } from "@/lib/fallback";
import {
  ANTHROPIC_MODELS,
  MODEL_SIZES,
  OPENAI_MODELS,
  signInToken,
} from "@/lib/providers";
import { traced } from "@/lib/tracing";

// Which model answers each task. A call site names its task (modelFor), and
// this table chooses: a route is a provider and a size, resolved against
// MODEL_SIZES in providers.ts, so no model id lives in application code.
// A task's routes are in order; the ones after the first are its fallbacks.

export const TASKS = [
  "chat",
  "generate",
  "research",
  "summarize",
  "extract",
  "triage",
  "read",
  "judge",
] as const;
export type Task = (typeof TASKS)[number];

export type Provider = keyof typeof MODEL_SIZES;
export type Size = "small" | "large";
export type Route = `${Provider}/${Size}`;

export const ROUTE_NAMES: readonly Route[] = [
  "anthropic/small",
  "anthropic/large",
  "openai/small",
  "openai/large",
];

// Small models chat, extract, read and research; large ones lay out pages and
// triage, where Haiku put a request on the wrong team or priority 4 times as
// often (D18; the measurements are in docs/routing.md). Research: one agent on
// Haiku scored 0.98 on the 13 answer cases against the delegation's 1.00,
// under the 0.04 noise, for $0.0023 a question against $0.0302 (D20).
export const routes: Record<Task, readonly Route[]> = {
  chat: ["anthropic/small", "anthropic/large"],
  generate: ["anthropic/large", "anthropic/small"],
  research: ["anthropic/small", "anthropic/large"],
  summarize: ["anthropic/small", "anthropic/large"],
  extract: ["anthropic/small", "anthropic/large"],
  triage: ["anthropic/large", "anthropic/small"],
  read: ["anthropic/small", "anthropic/large"],
  judge: ["anthropic/large"],
};

const isTask = (value: string): value is Task =>
  (TASKS as readonly string[]).includes(value);
const isRoute = (value: string): value is Route =>
  (ROUTE_NAMES as readonly string[]).includes(value);

// ROUTES ("chat=anthropic/large,judge=anthropic/large") as overrides. A pair
// that names no task or no route throws, listing both, instead of routing to
// a default; empty is no override.
export function parseRoutes(
  value: string | undefined,
): Partial<Record<Task, Route>> {
  const overrides: Partial<Record<Task, Route>> = {};
  for (const pair of (value ?? "").split(",").map((p) => p.trim())) {
    if (!pair) continue;
    const [task, route, ...rest] = pair.split("=").map((p) => p.trim());
    if (
      !isTask(task) ||
      route === undefined ||
      !isRoute(route) ||
      rest.length
    ) {
      throw new Error(
        `ROUTES has "${pair}". Write task=route pairs, with a task among ${TASKS.join(", ")} and a route among ${ROUTE_NAMES.join(", ")}.`,
      );
    }
    overrides[task] = route;
  }
  return overrides;
}

// Checked when this module loads: in next dev, the first request that needs
// a model.
const OVERRIDES = parseRoutes(config.routes);

// A task's routes in order: an override first, then the task's others.
export function routesFor(
  task: Task,
  overrides: Partial<Record<Task, Route>> = OVERRIDES,
): readonly Route[] {
  const first = overrides[task];
  if (!first) return routes[task];
  // A task with one route (the judge, D19) has no fallback: an override stands alone.
  if (routes[task].length === 1) return [first];
  return [first, ...routes[task].filter((r) => r !== first)];
}

// OUTAGE ("claude-haiku-5-5", or "anthropic" for every Claude model): what
// fails on purpose, to rehearse a fallback on a laptop. A name that is no
// provider and no listed model throws, naming both, instead of failing nothing.
export function parseOutage(value: string | undefined): ReadonlySet<string> {
  const known = [
    ...Object.keys(MODEL_SIZES),
    ...ANTHROPIC_MODELS.map((m) => m.id),
    ...OPENAI_MODELS.map((m) => m.id),
  ];
  const names = (value ?? "")
    .split(",")
    .map((n) => n.trim())
    .filter(Boolean);
  for (const name of names) {
    if (!known.includes(name)) {
      throw new Error(
        `OUTAGE has "${name}". Name a provider or a model among ${known.join(", ")}.`,
      );
    }
  }
  return new Set(names);
}

const OUTAGE = parseOutage(config.outage);

export function idOf(route: Route): string {
  const [provider, size] = route.split("/") as [Provider, Size];
  return MODEL_SIZES[provider][size];
}

export type ModelOptions = {
  // Tests pass a fake fetch, so no request reaches the network.
  fetch?: typeof fetch;
  // How Claude signs in, when not ANTHROPIC_AUTH (the terminal's --auth).
  auth?: AnthropicAuth;
  // What fails on purpose, when not OUTAGE (tests).
  outage?: ReadonlySet<string>;
};

// A model by its provider and id, through the provider's AI SDK adapter.
// Claude signs in with ANTHROPIC_API_KEY, or, with ANTHROPIC_AUTH=login or no
// key, with the token of `ant auth login` (on your machine; Vercel needs the
// key). Every call it makes inside a withTrace is recorded (tracing.ts).
// A model named in OUTAGE fails before the network, and the failure is traced.
// Use modelFor(task) in the app; this is for a run that pins its model.
export function aiModel(
  provider: Provider,
  id: string,
  options: ModelOptions = {},
): LanguageModelV4 {
  // A typo in a CLI's --model fails here, naming the choices, not as an API
  // error in the middle of a run.
  const ids = (provider === "openai" ? OPENAI_MODELS : ANTHROPIC_MODELS).map(
    (m) => m.id,
  );
  if (!ids.includes(id)) {
    throw new Error(
      `"${id}" is not on the ${provider} list. Use one of: ${ids.join(", ")}.`,
    );
  }
  const outage = options.outage ?? OUTAGE;
  const model = providerModel(provider, id, options);
  return traced(outage.has(provider) || outage.has(id) ? down(model) : model);
}

function providerModel(
  provider: Provider,
  id: string,
  options: ModelOptions,
): LanguageModelV4 {
  if (provider === "openai") {
    return createOpenAI({ apiKey: config.ai.openaiKey, fetch: options.fetch })(
      id,
    );
  }
  const key = config.ai.anthropicKey;
  const login = (options.auth ?? config.ai.anthropicAuth) === "login" || !key;
  return createAnthropic({
    ...(login ? { authToken: signInToken() } : { apiKey: key }),
    fetch: options.fetch,
  })(id);
}

export function modelOf(
  route: Route,
  options: ModelOptions = {},
): LanguageModelV4 {
  return aiModel(route.split("/")[0] as Provider, idOf(route), options);
}

// The model that answers a task: its routes in order, each one taking over
// when the one before fails in a way it might not (fallback.ts).
export function modelFor(
  task: Task,
  options: ModelOptions = {},
): LanguageModelV4 {
  return chain(routesFor(task).map((route) => modelOf(route, options)));
}
