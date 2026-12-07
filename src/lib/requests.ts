import { io } from "next/cache";
import { z } from "zod";

// Work requests: a piece of work someone files for a team.
// One schema validates the form, the API and the stored data, and the
// types below come from it. Requests live in memory until Day 5 (Postgres).

export const TEAMS = ["operations", "finance", "support"] as const;
export const PRIORITIES = ["low", "medium", "high"] as const;
export const STATUSES = ["open", "in_progress", "done"] as const;

export type Team = (typeof TEAMS)[number];
export type Priority = (typeof PRIORITIES)[number];
export type Status = (typeof STATUSES)[number];

export const TEAM_LABELS: Record<Team, string> = {
  operations: "Operations",
  finance: "Finance",
  support: "Support",
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

export const STATUS_LABELS: Record<Status, string> = {
  open: "Open",
  in_progress: "In progress",
  done: "Done",
};

// What someone fills in. Text is trimmed before its length is checked.
export const NewRequest = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Title needs at least 3 characters")
    .max(120, "Title can have at most 120 characters"),
  details: z
    .string()
    .trim()
    .max(2000, "Details can have at most 2000 characters")
    .default(""),
  team: z.enum(TEAMS, "Choose a team"),
  priority: z.enum(PRIORITIES, "Choose a priority").default("medium"),
});

// What the input looks like before parsing (defaults still optional).
export type NewRequestInput = z.input<typeof NewRequest>;

// A stored request: the input plus the fields the app sets.
export const WorkRequest = NewRequest.extend({
  id: z.uuid(),
  status: z.enum(STATUSES),
  createdAt: z.iso.datetime(),
});

export type WorkRequest = z.infer<typeof WorkRequest>;

// Next.js bundles each route on its own, so a module-level array would give
// one list per route. globalThis holds one list for the whole server process
// (its type is declared in src/types/globals.d.ts).

function requests(): WorkRequest[] {
  globalThis.workbotRequests ??= [];
  return globalThis.workbotRequests;
}

// Validates the input, then stores and returns the new request.
// Throws a ZodError when the input is invalid: callers that show errors
// should safeParse with NewRequest first.
export function createRequest(input: unknown): WorkRequest {
  const data = NewRequest.parse(input);
  const request = WorkRequest.parse({
    ...data,
    id: crypto.randomUUID(),
    status: "open",
    createdAt: new Date().toISOString(),
  });
  requests().unshift(request);
  return request;
}

// Filters for the requests list, read from the address (?team=&status=).
// A repeated key counts once (its first value), and an unknown or missing
// value means "no filter", so a bad link still shows a list instead of failing.
const firstValue = (value: unknown) =>
  Array.isArray(value) ? value[0] : value;

export const RequestFilters = z.object({
  team: z.preprocess(firstValue, z.enum(TEAMS).optional()).catch(undefined),
  status: z
    .preprocess(firstValue, z.enum(STATUSES).optional())
    .catch(undefined),
});

export type RequestFilters = z.infer<typeof RequestFilters>;

// Turns search params (or anything else) into filters. Never throws.
export function parseRequestFilters(input: unknown): RequestFilters {
  const result = RequestFilters.safeParse(input);
  return result.success ? result.data : {};
}

// Requests that match the filters, newest first; no filters means every
// request. io() tells Next.js this read happens at request time, so pages
// that call it render on each request.
export async function listRequests(
  filters: RequestFilters = {},
): Promise<WorkRequest[]> {
  await io();
  return requests()
    .filter(
      (request) =>
        (!filters.team || request.team === filters.team) &&
        (!filters.status || request.status === filters.status),
    )
    .map((request) => ({ ...request })); // copies: callers can't edit the store
}

// One request by its id, or undefined when there is none. Reads at request
// time, like listRequests.
export async function getRequest(id: string): Promise<WorkRequest | undefined> {
  await io();
  const request = requests().find((r) => r.id === id);
  return request && { ...request }; // a copy, like listRequests
}

// The statuses a request can move to: every status but its current one.
export function nextStatuses(current: Status): Status[] {
  return STATUSES.filter((status) => status !== current);
}

// Moves a request to a new status and returns it, or undefined when no
// request has that id.
export function setRequestStatus(
  id: string,
  status: Status,
): WorkRequest | undefined {
  const request = requests().find((r) => r.id === id);
  if (!request) return undefined;
  request.status = status;
  return { ...request };
}

// Empties the list. For tests only.
export function clearRequests(): void {
  requests().length = 0;
}
