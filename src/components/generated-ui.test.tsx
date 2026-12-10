import { createStateStore, type Spec } from "@json-render/core";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/requests/route";
import {
  changedLeaves,
  GeneratedUI,
  registry,
  registryHandlers,
} from "@/components/generated-ui";
import { catalog, SUBMIT_RESULT_PATH } from "@/lib/catalog";
import { clearRequests, listRequests } from "@/lib/requests";

// A dashboard as the model streams it: numbers inline and through $state.
const dashboard: Spec = {
  root: "page",
  state: {
    summary: { open: 7 },
    byTeam: [
      { label: "Operations", value: 4 },
      { label: "Finance", value: 2 },
    ],
    latest: [{ title: "Renew the office lease", team: "operations" }],
  },
  elements: {
    page: {
      type: "Page",
      props: { title: "Operations overview" },
      children: ["kpis", "chart", "pie", "table"],
    },
    kpis: { type: "Grid", props: { columns: 2 }, children: ["total", "open"] },
    total: {
      type: "Metric",
      props: { label: "Total requests", value: 1234 },
      children: [],
    },
    open: {
      type: "Metric",
      props: { label: "Open", value: { $state: "/summary/open" } },
      children: [],
    },
    chart: {
      type: "BarChart",
      props: { title: "Requests by team", data: { $state: "/byTeam" } },
      children: [],
    },
    pie: {
      type: "PieChart",
      props: { title: "By team", data: { $state: "/byTeam" } },
      children: [],
    },
    table: {
      type: "Table",
      props: {
        columns: [
          { key: "title", label: "Title" },
          { key: "team", label: "Team" },
        ],
        rows: { $state: "/latest" },
      },
      children: [],
    },
  },
};

const render = (spec: Spec | null) =>
  renderToStaticMarkup(<GeneratedUI spec={spec} />);

describe("GeneratedUI", () => {
  it("has a renderer for every catalog component", () => {
    for (const name of catalog.componentNames) {
      expect(registry, name).toHaveProperty(name);
    }
  });

  it("draws a dashboard with values inline and from state", () => {
    const html = render(dashboard);
    expect(html).toContain("Operations overview");
    expect(html).toContain("1,234");
    expect(html).toContain(">7<");
    expect(html).toContain("Requests by team");
    expect(html).toContain("Operations");
    expect(html).toContain("<svg");
    expect(html).toContain("Renew the office lease");
  });

  it("draws a page that is still streaming: an element whose data has not arrived", () => {
    const partial: Spec = {
      root: "page",
      elements: {
        page: { type: "Page", props: { title: "Loading" }, children: ["c"] },
        c: {
          type: "BarChart",
          props: { title: "By team", data: { $state: "/byTeam" } },
          children: [],
        },
        // "missing" is listed nowhere yet: the stream has not sent it.
      },
    };
    const html = render(partial);
    expect(html).toContain("By team");
    expect(html).toContain('aria-busy="true"');
  });

  it("draws a form whose fields are bound to state", () => {
    const form: Spec = {
      root: "form",
      state: { form: { title: "Laptop for a new hire", team: "support" } },
      elements: {
        form: {
          type: "Form",
          props: { title: "New request" },
          children: ["title", "team", "send"],
        },
        title: {
          type: "Input",
          props: { label: "Title", value: { $bindState: "/form/title" } },
          children: [],
        },
        team: {
          type: "Select",
          props: {
            label: "Team",
            value: { $bindState: "/form/team" },
            options: [
              { label: "Operations", value: "operations" },
              { label: "Support", value: "support" },
            ],
          },
          children: [],
        },
        send: {
          type: "Button",
          props: { label: "Submit request" },
          children: [],
        },
      },
    };
    const html = render(form);
    expect(html).toContain('value="Laptop for a new hire"');
    expect(html).toMatch(/<option[^>]*value="support" selected=""/);
    expect(html).toContain("Submit request");
  });

  it("draws nothing before the first patch", () => {
    expect(render(null)).toBe("");
    expect(render({ root: "", elements: {} })).toBe("");
  });
});

describe("changedLeaves", () => {
  it("returns every leaf the first time, arrays as one leaf", () => {
    const copied = new Map<string, string>();
    expect(
      changedLeaves(
        { form: { title: "", team: "support" }, rows: [1, 2] },
        copied,
      ),
    ).toEqual({ "/form/title": "", "/form/team": "support", "/rows": [1, 2] });
  });

  it("returns only what a later patch changed", () => {
    const copied = new Map<string, string>();
    changedLeaves({ form: { title: "" }, rows: [1] }, copied);
    expect(
      changedLeaves(
        { form: { title: "", team: "finance" }, rows: [1, 2] },
        copied,
      ),
    ).toEqual({ "/form/team": "finance", "/rows": [1, 2] });
  });

  it("keeps a value typed while the page streams", () => {
    const copied = new Map<string, string>();
    const store = createStateStore({});
    store.update(changedLeaves({ form: { title: "" } }, copied));

    store.set("/form/title", "Laptop for a new hire"); // typed by hand
    store.update(
      changedLeaves({ form: { title: "", priority: "high" } }, copied),
    );

    expect(store.get("/form/title")).toBe("Laptop for a new hire");
    expect(store.get("/form/priority")).toBe("high");
  });
});

describe("the submit_request action", () => {
  beforeEach(async () => {
    await clearRequests();
    vi.stubGlobal("fetch", async (input: string, init: RequestInit) =>
      POST(
        new NextRequest(new Request(new URL(input, "http://localhost"), init)),
      ),
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("files the request and writes the outcome to the result path", async () => {
    const store = createStateStore({
      form: { title: "Laptop for a new hire" },
    });
    const handlers = registryHandlers(
      () => (updater) => {
        const next = updater(store.getSnapshot());
        store.update(
          Object.fromEntries(
            Object.entries(next).map(([key, value]) => [`/${key}`, value]),
          ),
        );
      },
      () => store.getSnapshot(),
    );

    await handlers.submit_request({
      title: "Laptop for a new hire",
      details: null,
      team: "support",
      priority: "high",
    });

    expect(store.get(SUBMIT_RESULT_PATH)).toMatchObject({ ok: true });
    expect(store.get("/form/title")).toBe("Laptop for a new hire");
    const [filed] = await listRequests();
    expect(filed.title).toBe("Laptop for a new hire");
  });
});
