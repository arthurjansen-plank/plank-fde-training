// Types for scripts/fleet.mjs, so its tests are type-checked.

export type Task = {
  id: string;
  title: string;
  body: string;
  changes: string[];
  reads: string[];
};

export const LABEL: string;
export const FIELDS: string[];
export function parseTasks(markdown: string): Task[];
export function overlaps(tasks: Task[]): { file: string; ids: string[] }[];
export function issueTitle(task: Task): string;
export function unfiled(tasks: Task[], existingTitles: string[]): Task[];
export function parseVerdict(review: string): "approve" | "request changes";

export type Lane = "local" | "cloud" | "adopted";
export type Entry = {
  id: string;
  issue: number;
  lane: Lane;
  starts: number;
  startedAt: number;
  running?: boolean;
  done?: boolean;
  pushed?: boolean;
  blocked?: string;
  pid?: number;
  sessionId?: string;
  cloudId?: string;
  error?: string;
  retries?: number;
  reviewedHead?: string;
  headAtRetry?: string;
  merged?: boolean;
  reverted?: boolean;
  approvedHead?: string;
  requeues?: number;
  ignorePRs?: number[];
  ciRetriedHead?: string;
};
export type FleetTask = { issue: number; id: string; title: string };

export const ROOT: string;
export const STATE_FILE: string;
export const MAX_STARTS: number;
export const CLOUD_HOURS: number;
export const PROTECTED: RegExp;
export function branchFor(issue: number | string): string;
export function briefFor(task: { issue: number; lane: Lane }): string;
export function plan(
  tasks: FleetTask[],
  state: Record<string, Entry>,
  slots: { local: number; cloud: number },
): { issue: number; lane: Lane }[];
export function readCloudStart(
  output: string,
): { ok: true; id: string } | { ok: false; retry: boolean; error: string };
export function strayFiles(changed: string[], allowed: string[]): string[];
export function changesIn(body: string): string[];
export function stateOf(
  entry: Entry | undefined,
  pr: { number: number; state: string; ci: string } | undefined,
  now?: number,
): string;
export function ciOf(
  checks?: {
    name?: string;
    context?: string;
    conclusion?: string;
    state?: string;
    status?: string;
  }[],
  required?: string[],
): string;
export function lastMessage(log: string): string;
export function dispatch(options: {
  local: number;
  cloud: number;
  only?: string[];
}): void;
export function status(): void;

export type QueuePR = {
  number: number;
  issue: number;
  state: string;
  head: string;
  ci: string;
  labels: string[];
};
export const PERSON: string;
export function pickReady(
  prs: QueuePR[],
  state: Record<string, Entry>,
  batch: number,
): QueuePR[];
export function afterVerdict(
  verdict: "approve" | "request changes",
  entry: Entry | undefined,
): "merge" | "retry" | "person";
export function percentiles(values: number[]): {
  median: number | null;
  p90: number | null;
};
export type Metrics = {
  merged: number;
  perHour: number;
  reverts: number;
  briefToMerge: { median: number | null; p90: number | null };
  startToMerge: { median: number | null; p90: number | null };
};
export function metrics(
  merged: { briefAt: number; startedAt: number; mergedAt: number }[],
  reverts: number,
): Metrics;
export function aliveFrom(stat: string): boolean;
export function onlyTimeouts(output: string): boolean;
export function blameOf(failure: {
  step: string;
  output?: string;
  lines: string;
}): "code" | "infra";
export function waiting(
  tasks: FleetTask[],
  state: Record<string, Entry>,
  prs: QueuePR[],
): FleetTask[];
export function merge(options: { batch: number }): Promise<void>;
export function report(options?: { json?: boolean }): Metrics;
export const QUEUE_STEPS: [string, string[]][];
export function writeFleetJson(
  metrics: Metrics,
  file: string,
  at?: string,
): void;
export function runFleet(options: {
  local: number;
  cloud: number;
  only?: string[];
  batch: number;
  rounds?: number;
}): Promise<void>;
export function livePR<P extends { number: number }>(
  pr: P | undefined,
  entry: Entry | undefined,
): P | undefined;
export function requeued(entry: Entry, oldPRs: number[]): Entry;
export function requeue(id: string): void;
