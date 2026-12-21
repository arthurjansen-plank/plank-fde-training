// Reads a recording into a timeline, and answers a question about it:
//   npm run video <file>
//   npm run video <file> -- --every 1 --ask "What did the second scene say?"
//   npm run video <file> -- --limit 30 --model claude-haiku-5-5
// Prints the frame count, the timeline (m:ss spans) and the answer, then the
// tokens and dollars. Needs ffmpeg (brew install ffmpeg) and the model's key.
// Thin wrapper around src/lib/video.ts.

import { pathToFileURL } from "node:url";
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

const USAGE =
  'Usage: npm run video <file> [-- --every seconds] [--limit n] [--ask "<question>"] [--model id]';

// The command line as checked values, or an Error that holds the usage line.
export function readArgs(argv: string[]) {
  const refuse = (why?: string) => new Error(why ? `${why}\n${USAGE}` : USAGE);
  const parse = () => {
    try {
      return parseArgs({
        args: argv,
        allowPositionals: true,
        options: {
          every: { type: "string", default: String(EVERY_SECONDS) },
          limit: { type: "string", default: String(MAX_FRAMES) },
          ask: { type: "string" },
          model: { type: "string", default: "claude-haiku-5-5" },
        },
      });
    } catch (error) {
      throw refuse(error instanceof Error ? error.message : String(error));
    }
  };
  const { values, positionals } = parse();
  const [file, extra] = positionals;
  const every = Number(values.every);
  const limit = Number(values.limit);
  if (extra !== undefined) {
    throw refuse(`Unexpected "${extra}": put the question after --ask.`);
  }
  if (values.ask !== undefined && !values.ask.trim()) {
    throw refuse("--ask needs a question.");
  }
  if (!file || !(every > 0) || !(Number.isInteger(limit) && limit >= 1)) {
    throw refuse();
  }
  return { file, every, limit, ask: values.ask, model: values.model };
}

async function main() {
  const args = readArgs(process.argv.slice(2));
  const { file, every, limit, ask } = args;

  const model = chatModel({ provider: "anthropic", model: args.model });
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
  if (ask) {
    console.log(`\nQ: ${ask}`);
    console.log(`A: ${await askRecording(scenes, ask, model, { onUse })}`);
  }
  console.error(
    `\n${DIM}${use.inputTokens} in / ${use.outputTokens} out, ${use.unknown ? "cost unknown" : `$${use.dollars.toFixed(4)}`}${RESET}`,
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
