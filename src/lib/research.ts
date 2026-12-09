import { z } from "zod";

import { config } from "@/lib/config";
import { getPolicy, listPolicies, type PolicySummary } from "@/lib/policies";
import type { Effort, Provider, ProviderName, Usage } from "@/lib/providers";
import { readPage, searchWeb } from "@/lib/web";

// /research: a chain of focused model calls instead of one giant prompt.
//   1. plan    (small model) pick up to 3 policies and up to 3 web searches
//   2. gather  (code)        read those policies, and the top web result each
//   3. extract (large model) the facts each source gives, as bullet points
//   4. write   (large model) the answer, a numbered citation after every fact
// Code checks the plan between steps 1 and 2 (valid JSON, known policies).

export type ResearchEvents = {
  // Each stage, as it starts.
  step(message: string): void;
  // The answer's text, as it streams (step 4 only).
  text(delta: string): void;
  // Every model call's tokens, so /cost can count the chain.
  spend(model: string, usage: Usage): void;
};

export type Source = {
  n: number;
  title: string;
  // /policies/<slug> or the page's URL.
  location: string;
  text: string;
};

// The models for each role, by provider: small plans, large extracts and writes.
export const RESEARCH_MODELS: Record<
  ProviderName,
  { small: string; large: string }
> = {
  anthropic: { small: "claude-haiku-5-5", large: "claude-sonnet-5-5" },
  openai: { small: "gpt-5.4-nano", large: "gpt-5.4-mini" },
};

export type ResearchOptions = {
  models?: { small: string; large: string };
  // Web search runs only with a key; tests pass fakes for both web steps.
  braveSearchKey?: string;
  search?: (query: string) => Promise<{ url: string }[]>;
  read?: (url: string) => Promise<{ title: string; text: string; url: string }>;
};

export const MAX_POLICIES = 3;
export const MAX_SEARCHES = 3;

// One call, the whole reply as text; its usage goes to spend.
async function ask(
  provider: Provider,
  on: ResearchEvents,
  model: string,
  system: string,
  messages: { role: "user" | "assistant"; content: string }[],
  effort: Effort,
  stream?: (delta: string) => void,
): Promise<string> {
  let reply = "";
  const usage = await provider.stream(
    { model, system, messages, maxTokens: 4000, effort },
    {
      text: (delta) => {
        reply += delta;
        stream?.(delta);
      },
    },
  );
  on.spend(model, usage);
  return reply;
}

// --------------------------------------------------------------- 1. plan

export function planSchema(slugs: string[]) {
  return z.strictObject({
    policies: z.array(z.enum(slugs as [string, ...string[]])).max(MAX_POLICIES),
    searches: z.array(z.string().trim().min(1)).max(MAX_SEARCHES),
  });
}
export type Plan = { policies: string[]; searches: string[] };

// The JSON in a reply, without the code fence a model may wrap it in.
function jsonOf(reply: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(reply);
  return JSON.parse((fenced ? fenced[1] : reply).trim());
}

function parsePlan(reply: string, slugs: string[]) {
  try {
    const result = planSchema(slugs).safeParse(jsonOf(reply));
    if (result.success) return { plan: result.data };
    const issues = result.error.issues
      .map((i) => `${i.path.join(".") || "plan"}: ${i.message}`)
      .join("; ");
    return { error: issues };
  } catch (error) {
    return {
      error: `not JSON (${error instanceof Error ? error.message : error})`,
    };
  }
}

async function plan(
  question: string,
  policies: PolicySummary[],
  webOn: boolean,
  provider: Provider,
  model: string,
  on: ResearchEvents,
): Promise<Plan> {
  const system = [
    "You plan research for WorkBot, a company's operations assistant.",
    `Pick up to ${MAX_POLICIES} company policies that could answer the question, by slug, from this list:`,
    ...policies.map((p) => `- ${p.slug}: ${p.title}. ${p.summary}`),
    webOn
      ? `Also write up to ${MAX_SEARCHES} specific web searches, only for facts outside these policies; none for company rules.`
      : "Web search is off: leave searches empty.",
    'Reply with JSON only, no prose: {"policies": ["slug"], "searches": ["query"]}',
  ].join("\n");
  const slugs = policies.map((p) => p.slug);
  const messages = [{ role: "user" as const, content: question }];

  const first = await ask(provider, on, model, system, messages, "low");
  const firstTry = parsePlan(first, slugs);
  if (firstTry.plan)
    return webOn ? firstTry.plan : { ...firstTry.plan, searches: [] };

  // One retry, with the validation error.
  on.step("The plan wasn't valid JSON; asking once more.");
  const second = await ask(
    provider,
    on,
    model,
    system,
    [
      ...messages,
      { role: "assistant", content: first },
      {
        role: "user",
        content: `That plan was invalid: ${firstTry.error}. Reply with the JSON only.`,
      },
    ],
    "low",
  );
  const secondTry = parsePlan(second, slugs);
  if (!secondTry.plan) {
    throw new Error(`The research plan was invalid twice: ${secondTry.error}`);
  }
  return webOn ? secondTry.plan : { ...secondTry.plan, searches: [] };
}

// ------------------------------------------------------------- 2. gather

async function gather(
  chosen: Plan,
  options: ResearchOptions & { braveSearchKey?: string },
  on: ResearchEvents,
): Promise<Source[]> {
  const sources: Omit<Source, "n">[] = [];
  for (const slug of chosen.policies) {
    const policy = await getPolicy(slug);
    if (policy) {
      sources.push({
        title: `${policy.title} policy`,
        location: `/policies/${slug}`,
        text: policy.body,
      });
    }
  }

  const key = options.braveSearchKey;
  const search =
    options.search ??
    (key ? (query: string) => searchWeb(query, { key, count: 1 }) : undefined);
  const read = options.read ?? ((url: string) => readPage(url));
  if (search) {
    for (const query of chosen.searches) {
      try {
        const [top] = await search(query);
        if (!top) continue;
        const page = await read(top.url);
        sources.push({
          title: page.title || page.url,
          location: page.url,
          text: page.text,
        });
      } catch (error) {
        on.step(
          `Skipped the search "${query}": ${error instanceof Error ? error.message : error}`,
        );
      }
    }
  }
  return sources.map((source, i) => ({ ...source, n: i + 1 }));
}

// ------------------------------------------------------------ 3. extract

const NOTHING = "Nothing relevant.";

async function extract(
  question: string,
  source: Source,
  provider: Provider,
  model: string,
  on: ResearchEvents,
): Promise<string> {
  const system = [
    "You extract facts from one source for a research question.",
    "List every fact in the source that helps answer the question, as short bullet points, keeping exact numbers, limits and conditions.",
    "Use only what the source says. Add nothing.",
    `If nothing in it is relevant, reply exactly: ${NOTHING}`,
  ].join("\n");
  const content = `Question: ${question}\n\nSource: ${source.title} (${source.location})\n\n${source.text}`;
  return (
    await ask(provider, on, model, system, [{ role: "user", content }], "low")
  ).trim();
}

// -------------------------------------------------------------- 4. write

export const WRITE_PROMPT = [
  "You are WorkBot, answering an employee's question from research notes.",
  "Use only the notes. Put a citation like [1] right after every fact, using the source's number.",
  "Answer first, in a few short sentences or bullets, then a line 'Sources:' with one line per source you cited: [n] title, location.",
  "If the notes don't answer the question, say so and name the policy owner or team to ask.",
].join("\n");

export async function research(
  question: string,
  provider: Provider,
  on: ResearchEvents,
  options: ResearchOptions = {},
): Promise<string> {
  const models = options.models ?? RESEARCH_MODELS[provider.name];
  const braveSearchKey = options.braveSearchKey ?? config.braveSearchKey;
  const webOn = Boolean(options.search ?? braveSearchKey);

  on.step(`Planning sources (${models.small})…`);
  const chosen = await plan(
    question,
    await listPolicies(),
    webOn,
    provider,
    models.small,
    on,
  );
  const picked = [
    ...chosen.policies.map((slug) => `policy ${slug}`),
    ...chosen.searches.map((query) => `search "${query}"`),
  ];
  on.step(`Reading ${picked.length ? picked.join(", ") : "no sources"}…`);
  const sources = await gather(chosen, { ...options, braveSearchKey }, on);

  on.step(
    `Extracting facts from ${sources.length} source${sources.length === 1 ? "" : "s"} (${models.large})…`,
  );
  const notes: string[] = [];
  for (const source of sources) {
    const facts = await extract(question, source, provider, models.large, on);
    if (facts !== NOTHING) {
      notes.push(
        `[${source.n}] ${source.title} (${source.location})\n${facts}`,
      );
    }
  }

  on.step(`Writing the answer (${models.large})…`);
  const content = `Question: ${question}\n\nNotes:\n\n${notes.length ? notes.join("\n\n") : "(No source had anything relevant.)"}`;
  return ask(
    provider,
    on,
    models.large,
    WRITE_PROMPT,
    [{ role: "user", content }],
    "medium",
    (delta) => on.text(delta),
  );
}
