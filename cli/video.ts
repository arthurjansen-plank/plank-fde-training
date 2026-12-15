// Reads a recording into a timeline, and answers a question about it:
//   npm run video <file>
//   npm run video <file> -- --every 1 --ask "What did the second scene say?"
//   npm run video <file> -- --limit 30 --model claude-haiku-5-5
// Prints the frame count, the timeline (m:ss spans) and the answer, then the
// tokens and dollars. Needs ffmpeg (brew install ffmpeg) and the model's key.
// Thin wrapper around src/lib/video.ts.

import { parseArgs } from "node:util";

import {
  askRecording,
  clock,
  describeFrames,
  duration,
  EVERY_SECONDS,
  extractFrames,
  formatTimeline,
  MAX_FRAMES,
  type ModelUse,
  summarize,
} from "@/lib/video";
import { chatModel } from "@/lib/web-chat";

const DIM = "\x1b[2m";
const RESET = "\x1b[0m";

async function main() {
  const { values, positionals } = parseArgs({
    args: process.argv.slice(2),
    allowPositionals: true,
    options: {
      every: { type: "string", default: String(EVERY_SECONDS) },
      limit: { type: "string", default: String(MAX_FRAMES) },
      ask: { type: "string" },
      model: { type: "string", default: "claude-haiku-5-5" },
    },
  });
  const file = positionals[0];
  const every = Number(values.every);
  const limit = Number(values.limit);
  if (!file || !(every > 0) || !(Number.isInteger(limit) && limit >= 1)) {
    console.error(
      'Usage: npm run video <file> [-- --every seconds] [--limit n] [--ask "<question>"] [--model id]',
    );
    process.exit(1);
  }

  const model = chatModel({ provider: "anthropic", model: values.model });
  const use = { inputTokens: 0, outputTokens: 0, dollars: 0, unknown: false };
  const onUse = (u: ModelUse) => {
    use.inputTokens += u.inputTokens;
    use.outputTokens += u.outputTokens;
    if (u.dollars === undefined) use.unknown = true;
    else use.dollars += u.dollars;
  };

  const [frames, seconds] = await Promise.all([
    extractFrames(file, { every, limit }),
    duration(file),
  ]);
  console.log(
    `${frames.length} frames from ${clock(seconds)} (1 every ${every} s)`,
  );
  const scenes = await describeFrames(frames, model, { onUse });
  const spans = await summarize(scenes, model, { seconds, onUse });
  console.log(`\n${formatTimeline(spans)}`);
  if (values.ask) {
    console.log(`\nQ: ${values.ask}`);
    console.log(
      `A: ${await askRecording(scenes, values.ask, model, { onUse })}`,
    );
  }
  console.error(
    `\n${DIM}${use.inputTokens} in / ${use.outputTokens} out, ${use.unknown ? "cost unknown" : `$${use.dollars.toFixed(4)}`}${RESET}`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
