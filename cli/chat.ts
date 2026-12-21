// WorkBot in the terminal: npm run chat [-- --provider openai --model ...].
// A thin loop around Session (src/lib/session.ts); the flags and commands
// live in src/lib/chat.ts. Keys come from .env.local, or Claude signs in
// through `ant auth login` with --auth login.

import { createInterface } from "node:readline/promises";

import {
  type ChatFlags,
  formatToolCall,
  HELP,
  parseChatFlags,
  runCommand,
  runInvestigation,
  runResearch,
} from "@/lib/chat";
import { config } from "@/lib/config";
import { anthropic, LOGIN_PROFILE, openai } from "@/lib/providers";
import { Session } from "@/lib/session";
import { chatModel, smallModelId } from "@/lib/web-chat";

export function readFlags(
  argv: string[],
): { help: true } | { help: false; flags: ChatFlags } {
  if (argv.includes("--help") || argv.includes("-h")) return { help: true };
  return { help: false, flags: parseChatFlags(argv) };
}

// What to do with the command line: print `out` and exit with `code`, or
// start a chat with `flags`.
export function run(
  argv: string[],
): { code: number; out: string } | { flags: ChatFlags } {
  try {
    const read = readFlags(argv);
    return read.help ? { code: 0, out: HELP } : { flags: read.flags };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { code: 1, out: `${message}\n${HELP}` };
  }
}

async function main() {
  const start = run(process.argv.slice(2));
  if ("code" in start) {
    const print = start.code === 0 ? console.log : console.error;
    print(start.out);
    process.exit(start.code);
  }

  const { auth = config.ai.anthropicAuth, ...options } = start.flags;
  const session = new Session({
    providers: { anthropic: anthropic({ auth }), openai: openai() },
    ...options,
  });
  const terminal = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  terminal.on("close", () => process.exit(0));

  console.log(
    `WorkBot on ${session.provider}/${session.model}. Type /help for commands.`,
  );
  if (auth === "login") {
    console.log(
      `Claude signs in through ant auth login (profile "${LOGIN_PROFILE}"), not a key.`,
    );
  }
  for (;;) {
    const line = (await terminal.question("\nyou> ")).trim();
    if (!line) continue;

    const command = runCommand(session, line);
    if (command?.research) {
      try {
        await runResearch(session, command.research, (text) =>
          process.stdout.write(text),
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.log(`\nResearch failed: ${message}`);
      }
      continue;
    }
    if (command?.investigate) {
      try {
        // The analyst runs on the session's model, the specialists on the
        // provider's small one, all on the AI SDK.
        const small = smallModelId(session.provider);
        await runInvestigation(
          session,
          command.investigate,
          (text) => process.stdout.write(text),
          {
            analyst: {
              model: chatModel(
                { provider: session.provider, model: session.model },
                { auth },
              ),
              id: session.model,
            },
            specialist: {
              model: chatModel(
                { provider: session.provider, model: small },
                { auth },
              ),
              id: small,
            },
            braveSearchKey: config.braveSearchKey,
          },
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.log(`\nInvestigation failed: ${message}`);
      }
      continue;
    }
    if (command) {
      console.log(command.output);
      if (command.exit) terminal.close();
      continue;
    }

    process.stdout.write("workbot> ");
    try {
      await session.send(line, {
        text: (text) => process.stdout.write(text),
        tool: (call) => process.stdout.write(formatToolCall(call)),
      });
      process.stdout.write("\n");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.log(`\nError: ${message}\n(This turn was not kept.)`);
    }
  }
}

// A test imports this file without starting a chat.
if (!process.env.VITEST) main();
