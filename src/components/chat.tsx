"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";

import { ErrorResponse, RateLimitResponse } from "@/app/api/chat/types";
import { Message } from "@/components/message";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { isNearBottom, MODEL_UNREACHABLE, shouldSend } from "@/lib/chat-ui";

// Every chat on the page talks to the same route; the id keeps conversations
// apart (the console's assistant uses its own).
const transport = new DefaultChatTransport({ api: "/api/chat" });

const ErrorBody = z.object({ error: z.string() });

const STREAM_ERRORS = [MODEL_UNREACHABLE, "The reply failed."];

// The one 400 issue a person can act on: the route's own words for a question
// too long. Other issues (a malformed message) stay out of sight.
const TOO_LONG = /^The question is longer than \d+ characters\.$/;

// What to say when a reply fails. The AI SDK makes a refused request's whole
// body the error's message, so a JSON body from /api/chat is read back here.
export function replyError(error: Error | undefined): string {
  if (!error?.message) return "The reply failed.";
  // The stream's own words (replyErrorText in web-chat.ts), shown as they are.
  if (STREAM_ERRORS.includes(error.message)) return error.message;

  let body: unknown;
  try {
    body = JSON.parse(error.message);
  } catch {
    return `The reply failed: ${error.message}`;
  }

  const limited = RateLimitResponse.safeParse(body);
  if (limited.success) {
    const { retryAfter } = limited.data;
    const unit = retryAfter === 1 ? "second" : "seconds";
    return `Too many messages for now. Try again in ${retryAfter} ${unit}.`;
  }

  const invalid = ErrorResponse.safeParse(body);
  const tooLong = invalid.success
    ? invalid.data.issues.find((issue) => TOO_LONG.test(issue.message))
    : undefined;
  if (tooLong) return `The reply failed: ${tooLong.message}`;

  const refused = ErrorBody.safeParse(body);
  return refused.success
    ? `The reply failed: ${refused.data.error}.`
    : `The reply failed: ${error.message}`;
}

// The web chat: the conversation, streaming as WorkBot writes, and a box to
// write in. It follows the stream while the reader is at the bottom. A saved
// conversation comes in as initialMessages; onMessages hears each change
// (not every streamed word: once a message is added, and when a reply ends).
export function Chat({
  id,
  initialMessages,
  onMessages,
  assistant,
  className = "",
}: {
  id: string;
  // The customer's name for the assistant (content/customer.json), from the page.
  assistant: string;
  initialMessages?: UIMessage[];
  onMessages?: (messages: UIMessage[]) => void;
  className?: string;
}) {
  const { messages, sendMessage, status, stop, error, regenerate } = useChat({
    id,
    messages: initialMessages,
    transport,
  });

  useEffect(() => {
    if (messages.length > 0 && status !== "streaming") onMessages?.(messages);
  }, [messages, status, onMessages]);

  const [input, setInput] = useState("");
  const [following, setFollowing] = useState(true);
  const list = useRef<HTMLDivElement>(null);

  const busy = status === "submitted" || status === "streaming";

  // New text arrived: scroll down, unless the reader scrolled up to read.
  useEffect(() => {
    const box = list.current;
    if (following && box) box.scrollTop = box.scrollHeight;
  }, [messages, status, following]);

  function send() {
    const text = input.trim();
    if (!text || busy) return;
    void sendMessage({ text });
    setInput("");
    setFollowing(true);
  }

  return (
    <div className={`flex min-h-0 flex-1 flex-col ${className}`}>
      <div
        ref={list}
        onScroll={(event) => setFollowing(isNearBottom(event.currentTarget))}
        className="relative flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-1 py-6"
        aria-live="polite"
      >
        {messages.length === 0 && (
          <p className="m-auto max-w-sm text-center text-muted-foreground">
            Ask about a policy, a request or a calculation. {assistant} shows
            each tool it uses.
          </p>
        )}
        {messages.map((message) => (
          <Message key={message.id} message={message} />
        ))}
        {status === "submitted" && (
          <span
            role="status"
            aria-label={`${assistant} is thinking`}
            className="size-2.5 animate-pulse rounded-full bg-zinc-400"
          />
        )}
        {status === "error" && (
          <div className="flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            <span>{replyError(error)}</span>
            <Button size="xs" variant="outline" onClick={() => regenerate()}>
              Retry
            </Button>
          </div>
        )}
      </div>

      {!following && (
        <Button
          size="xs"
          variant="outline"
          // relative z-10: the button sits 36px up over the list, and the list
          // (relative) would otherwise be drawn on top and take the click.
          className="relative z-10 mx-auto -mt-9 mb-2 rounded-full shadow-sm"
          onClick={() => {
            const box = list.current;
            if (box) box.scrollTop = box.scrollHeight;
            setFollowing(true);
          }}
        >
          ↓ Jump to latest
        </Button>
      )}

      <form
        className="border-t pt-4"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        <div className="flex items-end gap-2 rounded-xl border px-3 py-2 focus-within:ring-2 focus-within:ring-ring/50">
          <Textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (
                shouldSend({
                  ...event,
                  isComposing: event.nativeEvent.isComposing,
                })
              ) {
                event.preventDefault();
                send();
              }
            }}
            placeholder={`Ask ${assistant} anything…`}
            aria-label="Message"
            rows={1}
            className="max-h-48 min-h-0 resize-none border-0 px-0 shadow-none focus-visible:ring-0"
          />
          {busy ? (
            <Button type="button" variant="outline" onClick={() => stop()}>
              ■ Stop
            </Button>
          ) : (
            <Button type="submit" disabled={!input.trim()}>
              Send ↵
            </Button>
          )}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Enter to send · Shift+Enter for a new line
        </p>
      </form>
    </div>
  );
}
