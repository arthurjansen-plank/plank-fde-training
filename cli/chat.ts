// WorkBot in the terminal: npm run chat [-- --provider openai --model ...].
// A thin loop around Session (src/lib/session.ts); the flags and commands
// live in src/lib/chat.ts. Keys come from .env.local, or Claude signs in
// through `ant auth login` with --auth login.

import { createInterface } from "node:readline/promises";

import {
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

async function main() {
  let flags;
  try {
    flags = parseChatFlags(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    console.error(HELP);
    process.exit(1);
  }

  const { auth = config.ai.anthropicAuth, ...options } = flags;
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

main();
