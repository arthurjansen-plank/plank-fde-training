import {
  type Effort,
  type Message,
  type Provider,
  type ProviderName,
  type StreamEvents,
  type Usage,
} from "@/lib/providers";
import { SYSTEM_PROMPT } from "@/lib/system-prompt";
import { type Tool } from "@/lib/tool";
import { employeeTools } from "@/lib/tools";

// A conversation with WorkBot: the history, the settings for the next turn
// and what each turn cost. It knows nothing about the terminal, so the chat
// in cli/chat.ts and the tests drive it the same way.

export type SessionOptions = {
  providers: Record<ProviderName, Provider>;
  provider?: ProviderName;
  // Defaults to the provider's first model.
  model?: string;
  system?: string;
  effort?: Effort;
  temperature?: number;
  maxTokens?: number;
  // The tools offered to the model; employeeTools() by default.
  tools?: readonly Tool[];
};

// One answered turn: who answered and the tokens it used.
export type Turn = { provider: ProviderName; model: string; usage: Usage };

export type ModelCost = {
  provider: ProviderName;
  model: string;
  turns: number;
  inputTokens: number;
  outputTokens: number;
  // null when the model has no price in its provider's list.
  dollars: number | null;
};

export type Cost = {
  inputTokens: number;
  outputTokens: number;
  // The priced models only.
  dollars: number;
  models: ModelCost[];
  unpriced: string[];
};

export class Session {
  readonly providers: Record<ProviderName, Provider>;
  system: string;
  effort: Effort | undefined;
  temperature: number | undefined;
  maxTokens: number | undefined;
  tools: readonly Tool[];
  #provider: ProviderName;
  #model: string;
  #history: Message[] = [];
  #turns: Turn[] = [];

  constructor(options: SessionOptions) {
    this.providers = options.providers;
    this.system = options.system ?? SYSTEM_PROMPT;
    this.effort = options.effort;
    this.temperature = options.temperature;
    this.maxTokens = options.maxTokens;
    this.tools = options.tools ?? employeeTools();
    this.#provider = options.provider ?? "anthropic";
    this.#model = options.model ?? this.providers[this.#provider].models[0].id;
  }

  get provider(): ProviderName {
    return this.#provider;
  }

  get model(): string {
    return this.#model;
  }

  get history(): readonly Message[] {
    return this.#history;
  }

  get turns(): readonly Turn[] {
    return this.#turns;
  }

  // Moves the conversation to another provider or model; the history stays.
  // A model missing from the provider's list is allowed (a new model, say),
  // but /cost can't price it.
  setModel(provider: ProviderName, model?: string): void {
    this.#provider = provider;
    this.#model = model ?? this.providers[provider].models[0].id;
  }

  // Sends one message and streams the reply's text and tool calls to events.
  // The history keeps the question and the final answer only when the reply
  // completes (the tool calls stay inside the turn): a failed turn leaves
  // nothing behind, so the next message starts from a clean state.
  async send(text: string, events: StreamEvents): Promise<string> {
    const provider = this.providers[this.#provider];
    const question: Message = { role: "user", content: text };
    let answer = "";
    const usage = await provider.stream(
      {
        model: this.#model,
        system: this.system,
        messages: [...this.#history, question],
        maxTokens: this.maxTokens,
        effort: this.effort,
        temperature: this.temperature,
        tools: this.tools,
      },
      {
        text: (piece) => {
          answer += piece;
          events.text(piece);
        },
        tool: (call) => events.tool?.(call),
      },
    );
    this.#history.push(question, { role: "assistant", content: answer });
    this.#turns.push({ provider: this.#provider, model: this.#model, usage });
    return answer;
  }

  // Counts a model call made outside send(), such as each step of
  // /research, so /cost includes it. It adds nothing to the history.
  record(model: string, usage: Usage, provider = this.#provider): void {
    this.#turns.push({ provider, model, usage });
  }

  // Tokens and dollars so far, each turn priced by the model that answered it.
  cost(): Cost {
    const byModel = new Map<string, ModelCost>();
    for (const { provider, model, usage } of this.#turns) {
      const key = `${provider}/${model}`;
      const entry = byModel.get(key) ?? {
        provider,
        model,
        turns: 0,
        inputTokens: 0,
        outputTokens: 0,
        dollars: null,
      };
      entry.turns += 1;
      entry.inputTokens += usage.inputTokens;
      entry.outputTokens += usage.outputTokens;
      byModel.set(key, entry);
    }

    const models = [...byModel.values()].map((entry) => {
      const price = this.providers[entry.provider].models.find(
        (m) => m.id === entry.model,
      );
      const dollars = price
        ? (entry.inputTokens * price.inputPerMillion +
            entry.outputTokens * price.outputPerMillion) /
          1_000_000
        : null;
      return { ...entry, dollars };
    });

    return {
      inputTokens: models.reduce((sum, m) => sum + m.inputTokens, 0),
      outputTokens: models.reduce((sum, m) => sum + m.outputTokens, 0),
      dollars: models.reduce((sum, m) => sum + (m.dollars ?? 0), 0),
      models,
      unpriced: models.filter((m) => m.dollars === null).map((m) => m.model),
    };
  }
}
