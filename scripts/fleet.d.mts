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
