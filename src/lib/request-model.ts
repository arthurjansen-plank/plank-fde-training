import { z } from "zod";

import { requestTeams } from "@/lib/customer";

// Work requests: a piece of work someone files for a team.
// One schema validates the form, the API and every row read from the
// database, and the types below come from it. This file has no database code,
// so any component can import it; the queries live in src/lib/requests.ts.

// The customer's teams that take requests (content/customer.json), in its
// order. Its schema makes sure there is at least one: the default team.
const [first, ...rest] = requestTeams().map((team) => team.id);
if (first === undefined) throw new Error("The customer has no request team.");
export const TEAMS: readonly [string, ...string[]] = [first, ...rest];
export const PRIORITIES = ["low", "medium", "high"] as const;
export const STATUSES = ["open", "in_progress", "done"] as const;

export type Team = (typeof TEAMS)[number];
export type Priority = (typeof PRIORITIES)[number];
export type Status = (typeof STATUSES)[number];

export const TEAM_LABELS: Record<Team, string> = Object.fromEntries(
  requestTeams().map((team) => [team.id, team.name]),
);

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

// The rules for each field someone fills in, shared by filing and editing.
// Text is trimmed before its length is checked.
const fields = {
  title: z
    .string()
    .trim()
    .min(3, "Title needs at least 3 characters")
    .max(120, "Title can have at most 120 characters"),
  details: z
    .string()
    .trim()
    .max(2000, "Details can have at most 2000 characters"),
  team: z.enum(TEAMS, "Choose a team"),
  priority: z.enum(PRIORITIES, "Choose a priority"),
};

// What someone fills in to file a request.
export const NewRequest = z.object({
  ...fields,
  details: fields.details.default(""),
  priority: fields.priority.default("medium"),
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

// The statuses a request can move to: every status but its current one.
export function nextStatuses(current: Status): Status[] {
  return STATUSES.filter((status) => status !== current);
}

// What can change on a stored request: any field someone fills in, and the
// status. Built from the fields without their defaults, so a change that
// leaves out details or priority keeps them instead of resetting them.
export const RequestChanges = z
  .object({ ...fields, status: z.enum(STATUSES) })
  .partial();

export type RequestChanges = z.infer<typeof RequestChanges>;
