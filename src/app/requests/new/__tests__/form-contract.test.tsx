import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";

import { NewRequest } from "@/lib/request-model";
import { clearRequests, listRequests } from "@/lib/requests";

import { fileRequest } from "../actions";
import NewRequestPage from "../page";

// The form and the schema are written separately, in two files. If someone
// adds a field to one and not the other, the form either sends something the
// server drops or the server waits for something the form never sends.

const page = renderToStaticMarkup(<NewRequestPage />);
// The request form only: the page also has "File it from a document", a form
// of its own that sends a file, not these fields.
const markup =
  [...page.matchAll(/<form\b[\s\S]*?<\/form>/g)]
    .map((m) => m[0])
    .find((form) => form.includes('name="title"')) ?? "";

// The fields a browser would submit: named inputs, selects and textareas,
// minus the hidden fields React adds for the Server Action.
const fields = [
  ...markup.matchAll(/<(input|select|textarea)\b[^>]*\sname="([^"]+)"/g),
]
  .map((m) => m[2])
  .filter((name) => !name.startsWith("$ACTION"));

function optionsOf(select: string): { value: string; disabled: boolean }[] {
  const body = markup.match(
    new RegExp(`<select[^>]*name="${select}"[^>]*>([\\s\\S]*?)</select>`),
  )![1];
  return [...body.matchAll(/<option\b([^>]*)>/g)].map((m) => ({
    value: m[1].match(/value="([^"]*)"/)?.[1] ?? "",
    disabled: /\sdisabled=""/.test(m[1]),
  }));
}

describe("the intake form and the request schema", () => {
  beforeEach(() => clearRequests());

  it("submits exactly the fields the schema defines, each once", () => {
    expect([...fields].sort()).toEqual(Object.keys(NewRequest.shape).sort());
  });

  it("offers exactly the teams and priorities the schema accepts", () => {
    for (const [select, schema] of [
      ["team", NewRequest.shape.team],
      // priority has a default, which wraps the enum.
      ["priority", NewRequest.shape.priority.unwrap()],
    ] as const) {
      const choices = optionsOf(select)
        .filter((option) => !option.disabled)
        .map((option) => option.value);
      expect(choices.sort(), select).toEqual([...schema.options].sort());
    }
  });

  it("preselects the priority the schema defaults to", () => {
    const fallback = NewRequest.shape.priority.parse(undefined);
    const selected = markup.match(
      /<select[^>]*name="priority"[\s\S]*?<option[^>]*value="([^"]*)"[^>]*selected=""/,
    );
    expect(selected?.[1]).toBe(fallback);
  });

  it("makes you choose a team: the placeholder can't be submitted", () => {
    const placeholder = optionsOf("team").find((o) => o.value === "");
    expect(placeholder?.disabled).toBe(true);
  });

  it("every combination the form offers is filed by the server", async () => {
    const teams = optionsOf("team").filter((o) => !o.disabled);
    const priorities = optionsOf("priority");
    for (const team of teams) {
      for (const priority of priorities) {
        const form = new FormData();
        form.set("title", `Laptop for ${team.value}`);
        form.set("team", team.value);
        form.set("priority", priority.value);
        // A successful submit redirects, which Next.js signals by throwing.
        await expect(fileRequest({}, form)).rejects.toMatchObject({
          digest: expect.stringContaining("NEXT_REDIRECT"),
        });
      }
    }
    expect(await listRequests()).toHaveLength(teams.length * priorities.length);
  });
});
