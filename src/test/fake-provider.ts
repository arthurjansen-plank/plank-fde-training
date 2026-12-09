import type {
  Completion,
  Model,
  Provider,
  ProviderName,
  Usage,
} from "@/lib/providers";

// A Provider that answers from a script instead of the network. Each call to
// stream() takes the next reply (or error) and records the completion it got.

export type FakeReply = { text: string[]; usage: Usage } | { error: string };

export function fakeProvider(
  name: ProviderName,
  models: readonly Model[],
  replies: FakeReply[] = [],
) {
  const received: Completion[] = [];
  const provider: Provider = {
    name,
    models,
    async stream(completion, events) {
      // Tools hold functions, which structuredClone can't copy.
      const { tools, ...rest } = completion;
      received.push({ ...structuredClone(rest), tools });
      const reply = replies.shift() ?? {
        text: ["ok"],
        usage: { inputTokens: 1, outputTokens: 1 },
      };
      if ("error" in reply) throw new Error(reply.error);
      for (const piece of reply.text) events.text(piece);
      return reply.usage;
    },
  };
  return { provider, received, replies };
}
