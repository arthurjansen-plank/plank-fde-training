import {
  type GoldenCase,
  type IntakeCase,
  loadGolden,
  loadIntake,
} from "@/lib/eval";
import { type ExpectedDocument, loadExpected } from "@/lib/extract-eval";
import type { EvalTask } from "@/lib/route-eval";

// Each eval's cases, loaded in one place so every command scores the same
// ones. With smoke: true only the cases marked `smoke` are kept.

export type SuiteOptions = { smoke?: boolean };

export type Suite =
  | { task: "chat"; cases: GoldenCase[] }
  | { task: "triage"; cases: IntakeCase[] }
  | { task: "extract"; cases: ExpectedDocument[] };

const keep = <T extends { smoke: boolean }>(
  cases: T[],
  options: SuiteOptions | undefined,
): T[] => (options?.smoke ? cases.filter((c) => c.smoke) : cases);

export async function chatSuite(options?: SuiteOptions): Promise<Suite> {
  return { task: "chat", cases: keep(await loadGolden(), options) };
}

export async function triageSuite(options?: SuiteOptions): Promise<Suite> {
  return { task: "triage", cases: keep(await loadIntake(), options) };
}

export async function extractSuite(options?: SuiteOptions): Promise<Suite> {
  const { documents } = await loadExpected();
  return { task: "extract", cases: keep(documents, options) };
}

export function suiteFor(
  task: EvalTask,
  options?: SuiteOptions,
): Promise<Suite> {
  if (task === "chat") return chatSuite(options);
  if (task === "triage") return triageSuite(options);
  return extractSuite(options);
}
