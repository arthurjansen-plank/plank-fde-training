import { isTextUIPart, isToolUIPart, type UIMessage } from "ai";

import { Markdown } from "@/components/markdown";
import { ToolCall } from "@/components/tool-call";

// One message of the web chat. A person's message is a bubble on the right;
// WorkBot's is Markdown for its text, with each tool call in order.
export function Message({ message }: { message: UIMessage }) {
  if (message.role === "user") {
    const text = message.parts
      .filter(isTextUIPart)
      .map((part) => part.text)
      .join("\n");
    return (
      <div className="ml-auto max-w-[80%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 whitespace-pre-wrap text-primary-foreground">
        {text}
      </div>
    );
  }

  return (
    <div className="flex max-w-[90%] flex-col gap-3">
      {message.parts.map((part, index) => {
        if (isTextUIPart(part)) {
          return <Markdown key={index}>{part.text}</Markdown>;
        }
        if (isToolUIPart(part)) {
          return <ToolCall key={part.toolCallId} part={part} />;
        }
        return null;
      })}
    </div>
  );
}
