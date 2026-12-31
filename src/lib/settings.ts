import { z } from "zod";

import raw from "../../content/defaults.json";

// What a customer might change, read in one order of precedence: the product's
// defaults (content/defaults.json), then the customer's `settings`
// (content/customers/<id>.json), then ROUTES. config.ts resolves it once. config.ts
// and customer.ts import this file, so it imports neither of them.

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

// A provider and a size. routing.ts checks them against MODEL_SIZES.
export const ROUTE_NAMES = [
  "anthropic/small",
  "anthropic/large",
  "openai/small",
  "openai/large",
] as const;
export type Route = (typeof ROUTE_NAMES)[number];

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

// A task's routes in order.
const Routes = z
  .array(z.enum(ROUTE_NAMES))
  .min(1)
  .refine(
    (routes) => new Set(routes).size === routes.length,
    "A route is named twice",
  );

const EveryTask = z.strictObject(
  Object.fromEntries(TASKS.map((task) => [task, Routes])) as Record<
    Task,
    typeof Routes
  >,
);

// How many days each kind of data is kept (src/inngest/retention.ts).
const Days = z.int().positive();
const Retention = z.strictObject({
  tracesDays: Days,
  measurementsDays: Days,
  documentBytesDays: Days,
});

export const Settings = z.strictObject({
  routes: EveryTask,
  // How long read_url serves its saved copy of a page before fetching it again.
  pageMaxAgeMinutes: z.int().positive(),
  retention: Retention,
});
export type Settings = z.infer<typeof Settings>;

export const defaults: Settings = Settings.parse(raw);

// A customer's contract may keep data for less time than the product, never
// for more.
const atMost = (days: number) =>
  Days.max(days, `May only shorten the window of ${days} days`).optional();

// What a customer may change: the same fields, each optional.
export const Overrides = z.strictObject({
  routes: EveryTask.partial().optional(),
  pageMaxAgeMinutes: Settings.shape.pageMaxAgeMinutes.optional(),
  retention: z
    .strictObject({
      tracesDays: atMost(defaults.retention.tracesDays),
      measurementsDays: atMost(defaults.retention.measurementsDays),
      documentBytesDays: atMost(defaults.retention.documentBytesDays),
    })
    .optional(),
});
export type Overrides = z.infer<typeof Overrides>;

// A task the customer lists replaces the default's list for it. A ROUTES pair
// then puts its route first among the task's routes.
export function resolve(
  base: Settings,
  overrides: Overrides | undefined,
  routesEnv: string | undefined,
): Settings {
  const routes = { ...base.routes, ...overrides?.routes };
  const firsts = parseRoutes(routesEnv);
  for (const task of TASKS) {
    const first = firsts[task];
    if (!first) continue;
    // A task with one route (the judge, D19) has no fallback: the pair stands alone.
    routes[task] =
      routes[task].length === 1
        ? [first]
        : [first, ...routes[task].filter((r) => r !== first)];
  }
  return {
    routes,
    pageMaxAgeMinutes: overrides?.pageMaxAgeMinutes ?? base.pageMaxAgeMinutes,
    retention: { ...base.retention, ...overrides?.retention },
  };
}
