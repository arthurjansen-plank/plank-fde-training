import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// Records the props the page gives Chat.
const chats = vi.hoisted(() => [] as { id: string }[]);
vi.mock("@/components/chat", () => ({
  Chat: (props: { id: string }) => {
    chats.push(props);
    return <div data-chat={props.id} />;
  },
}));

import AdminAssistantPage from "./page";

describe("/admin/assistant", () => {
  it("shows the chat in a fixed-height panel, with the console's own conversation", () => {
    const markup = renderToStaticMarkup(<AdminAssistantPage />);
    expect(markup).toContain("Assistant");
    expect(markup).toMatch(/class="[^"]*h-\[36rem\][^"]*"><div data-chat=/);
    expect(chats).toEqual([{ id: "admin-assistant" }]);
  });

  it("uses an id the public chat never makes (those are random UUIDs)", () => {
    expect(chats[0].id).not.toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
  });
});
