import type { LanguageModelV4 } from "@ai-sdk/provider";
import { APICallError, RetryError, wrapLanguageModel } from "ai";

// A route's models as one model that falls back: when a model fails in a way
// another might not (an outage, a rate limit), the next one answers.

// True for a failure worth trying another model on: an API call that says it
// can be retried (5xx, 429, 408, no connection), or a retry that gave up on one.
// A 400 or a 401 would fail the same way on the next model.
export function isTransient(error: unknown): boolean {
  if (APICallError.isInstance(error)) return error.isRetryable;
  if (RetryError.isInstance(error)) {
    return (
      APICallError.isInstance(error.lastError) && error.lastError.isRetryable
    );
  }
  return false;
}

// A failure made on purpose (OUTAGE, in routing.ts): a 503 like a provider's,
// so the chain treats it as an outage, sent nowhere. Its message names the
// model and nothing else, so the traces may keep it.
const OUTAGE_URL = "outage://";

export function simulatedOutage(modelId: string): APICallError {
  return new APICallError({
    message: `Simulated outage of ${modelId}`,
    url: `${OUTAGE_URL}${modelId}`,
    requestBodyValues: {},
    statusCode: 503,
    isRetryable: true,
  });
}

export function isSimulatedOutage(error: unknown): error is APICallError {
  return APICallError.isInstance(error) && error.url.startsWith(OUTAGE_URL);
}

// The same model, failing every call with simulatedOutage before any request.
export function down(model: LanguageModelV4): LanguageModelV4 {
  return wrapLanguageModel({
    model,
    middleware: {
      specificationVersion: "v4",
      wrapGenerate: async () => {
        throw simulatedOutage(model.modelId);
      },
      wrapStream: async () => {
        throw simulatedOutage(model.modelId);
      },
    },
  });
}

// One model that tries `models` in order. A stream falls back only when it
// fails to start: once a part reached the caller, it is theirs.
export function chain(models: LanguageModelV4[]): LanguageModelV4 {
  if (models.length === 0) throw new Error("chain needs at least one model");
  const last = models[models.length - 1];
  return models.slice(0, -1).reduceRight(
    (next, model) =>
      wrapLanguageModel({
        model,
        middleware: {
          specificationVersion: "v4",
          wrapGenerate: async ({ doGenerate, params }) => {
            try {
              return await doGenerate();
            } catch (error) {
              if (!isTransient(error)) throw error;
              return next.doGenerate(params);
            }
          },
          wrapStream: async ({ doStream, params }) => {
            try {
              return await doStream();
            } catch (error) {
              if (!isTransient(error)) throw error;
              return next.doStream(params);
            }
          },
        },
      }),
    last,
  );
}
