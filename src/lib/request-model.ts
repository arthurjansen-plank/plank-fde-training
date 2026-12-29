import { z } from "zod";

// Work requests: a piece of work someone files for a team.
// This file has no database code and no customer, so any component can import
// it: requestModel(teams) builds the schemas that check a team, and the server
// builds them from the customer (src/lib/requests.ts). A stored request's team
// is any id; the queries live in src/lib/requests.ts.

export const PRIORITIES = ["low", "medium", "high"] as const;
export const STATUSES = ["open", "in_progress", "done"] as const;

// A team id: which ones exist is the customer's (src/lib/customer.ts), so the
// schemas that check it come from requestModel(teams).
export type Team = string;
export type Priority = (typeof PRIORITIES)[number];
export type Status = (typeof STATUSES)[number];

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
const text = {
  title: z
    .string()
    .trim()
    .min(3, "Title needs at least 3 characters")
    .max(120, "Title can have at most 120 characters"),
  details: z
    .string()
    .trim()
    .max(2000, "Details can have at most 2000 characters"),
  priority: z.enum(PRIORITIES, "Choose a priority"),
};

// What a client component composes before the server checks it: any team id.
export const RequestDraft = z.object({
  ...text,
  details: text.details.default(""),
  team: z.string().min(1, "Choose a team"),
  priority: text.priority.default("medium"),
});

// What the input looks like before parsing (defaults still optional).
export type RequestDraft = z.input<typeof RequestDraft>;
export type NewRequestInput = RequestDraft;
export type NewRequest = z.infer<typeof RequestDraft>;

// A stored request: the input plus the fields the app sets.
export const WorkRequest = RequestDraft.extend({
  id: z.uuid(),
  status: z.enum(STATUSES),
  createdAt: z.iso.datetime(),
});

export type WorkRequest = z.infer<typeof WorkRequest>;

// A repeated key counts once (its first value).
const firstValue = (value: unknown) =>
  Array.isArray(value) ? value[0] : value;

// The schemas that check a team against the customer's list.
export function requestModel(teams: readonly [Team, ...Team[]]) {
  const team = z.enum(teams, "Choose a team");

  // What someone fills in to file a request.
  const NewRequest = RequestDraft.extend({ team });

  // A stored request whose team is still one of the customer's.
  const StoredRequest = WorkRequest.extend({ team });

  // Filters for the requests list, read from the address (?team=&status=).
  // An unknown or missing value means "no filter", so a bad link still shows a
  // list instead of failing.
  const RequestFilters = z.object({
    team: z.preprocess(firstValue, team.optional()).catch(undefined),
    status: z
      .preprocess(firstValue, z.enum(STATUSES).optional())
      .catch(undefined),
  });

  // What can change on a stored request: any field someone fills in, and the
  // status. Built from the fields without their defaults, so a change that
  // leaves out details or priority keeps them instead of resetting them.
  const RequestChanges = z
    .object({ ...text, team, status: z.enum(STATUSES) })
    .partial();

  // Turns search params (or anything else) into filters. Never throws.
  function parseRequestFilters(input: unknown): RequestFilters {
    const result = RequestFilters.safeParse(input);
    return result.success ? result.data : {};
  }

  return {
    NewRequest,
    StoredRequest,
    RequestFilters,
    RequestChanges,
    parseRequestFilters,
  };
}

export type RequestFilters = { team?: Team; status?: Status };
export type RequestChanges = Partial<
  Pick<WorkRequest, "title" | "details" | "team" | "priority" | "status">
>;

// The statuses a request can move to: every status but its current one.
export function nextStatuses(current: Status): Status[] {
  return STATUSES.filter((status) => status !== current);
}
