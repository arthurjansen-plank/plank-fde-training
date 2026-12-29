import { defineCatalog } from "@json-render/core";
import { schema } from "@json-render/react/schema";
import { z } from "zod";

import { PRIORITIES } from "@/lib/request-model";

// The components a generated page may use (json-render). The model reads each
// description and props schema through catalog.prompt(), and the renderer draws
// only these types, so a page can never hold arbitrary HTML or JavaScript.
// Optional props are nullish: the prompt shows them as optional (`hint?`), so
// the model may leave them out or write null.

const tone = z.enum(["neutral", "info", "success", "warning", "danger"]);
const point = z.object({ label: z.string(), value: z.number() });
const option = z.object({ label: z.string(), value: z.string() });

export const catalog = defineCatalog(schema, {
  components: {
    // Layout
    Page: {
      props: z.object({
        title: z.string(),
        description: z.string().nullish(),
      }),
      slots: ["default"],
      description:
        "The root of every generated page: a title, an optional one-line description, then the content. Use exactly one, as the root.",
    },
    Stack: {
      props: z.object({
        direction: z.enum(["vertical", "horizontal"]).nullish(),
        gap: z.enum(["sm", "md", "lg"]).nullish(),
      }),
      slots: ["default"],
      description:
        "Puts children one after another, vertical by default. Use it to group a few elements inside a Card or a Tabs panel.",
    },
    Grid: {
      props: z.object({ columns: z.number().int().min(2).max(4) }),
      slots: ["default"],
      description:
        "Lays children out in 2 to 4 equal columns. Use it for a row of Metric cards or charts side by side.",
    },
    Card: {
      props: z.object({
        title: z.string().nullish(),
        description: z.string().nullish(),
      }),
      slots: ["default"],
      description:
        "A bordered box with an optional title. Use it to frame one chart, table, form or group of related numbers.",
    },

    // Text
    Heading: {
      props: z.object({
        text: z.string(),
        level: z.enum(["2", "3"]).nullish(),
      }),
      description:
        "A section heading inside a page (level 2 by default, 3 for a subsection). The page title belongs to Page, not here.",
    },
    Text: {
      props: z.object({
        text: z.string(),
        muted: z.boolean().nullish(),
      }),
      description:
        "A short paragraph of plain text. Use muted for a hint or a caption. Never put numbers here that a Metric or chart should show.",
    },

    // Numbers and labels
    Metric: {
      props: z.object({
        label: z.string(),
        value: z.union([z.number(), z.string()]),
        hint: z.string().nullish(),
        tone: tone.nullish(),
      }),
      description:
        "One key number with its label, such as 'Open requests: 12'. Use for KPIs, usually several in a Grid.",
    },
    Progress: {
      props: z.object({
        label: z.string(),
        value: z.number().min(0),
        max: z.number().positive(),
      }),
      description:
        "A bar showing how far a value is toward a maximum, such as done requests out of all requests.",
    },
    Badge: {
      props: z.object({ text: z.string(), tone }),
      description:
        "A small colored label for a status or a priority, such as 'High' with tone warning.",
    },
    Alert: {
      props: z.object({
        title: z.string(),
        text: z.string().nullish(),
        tone,
      }),
      description:
        "A highlighted message: a warning about the data, a success after a form is sent, or an error.",
    },

    // Data
    Table: {
      props: z.object({
        columns: z
          .array(z.object({ key: z.string(), label: z.string() }))
          .min(1),
        rows: z.array(
          z.record(z.string(), z.union([z.string(), z.number(), z.null()])),
        ),
        caption: z.string().nullish(),
      }),
      description:
        "Rows of records with chosen columns, such as the latest requests. Each row maps a column key to its value.",
    },
    BarChart: {
      props: z.object({ title: z.string(), data: z.array(point).min(1) }),
      description:
        "Compares a number across categories, such as requests by team or by status.",
    },
    LineChart: {
      props: z.object({ title: z.string(), data: z.array(point).min(2) }),
      description:
        "Shows a number changing over time, such as requests filed per day. Labels are the time points, in order.",
    },
    PieChart: {
      props: z.object({ title: z.string(), data: z.array(point).min(1) }),
      description:
        "Shows how a whole splits into a few parts (6 at most), such as requests by priority.",
    },
    Timeline: {
      props: z.object({
        items: z
          .array(
            z.object({
              date: z.string(),
              title: z.string(),
              text: z.string().nullish(),
              tone: tone.nullish(),
            }),
          )
          .min(1),
      }),
      description:
        "Events in date order, newest first, such as when requests were filed. Dates are ISO strings.",
    },
    Tabs: {
      props: z.object({
        tabs: z.array(z.object({ id: z.string(), label: z.string() })).min(2),
        active: z.string().nullish(),
      }),
      slots: ["default"],
      description:
        "Switches between panels. Give one child per tab, in the same order as tabs. Bind active to state ($bindState) to remember the open tab.",
    },

    // Form
    Form: {
      props: z.object({ title: z.string().nullish() }),
      slots: ["default"],
      description:
        "Groups form fields and the Button that submits them. Bind every field's value to state under /form.",
    },
    Input: {
      props: z.object({
        label: z.string(),
        value: z.string().nullish(),
        placeholder: z.string().nullish(),
      }),
      description:
        "A one-line text field. Bind value with $bindState, such as /form/title.",
    },
    Textarea: {
      props: z.object({
        label: z.string(),
        value: z.string().nullish(),
        placeholder: z.string().nullish(),
      }),
      description:
        "A multi-line text field for longer text, such as a request's details. Bind value with $bindState.",
    },
    Select: {
      props: z.object({
        label: z.string(),
        value: z.string().nullish(),
        options: z.array(option).min(1),
      }),
      description:
        "Picks one of a few fixed options, such as a team or a priority. Bind value with $bindState.",
    },
    Checkbox: {
      props: z.object({
        label: z.string(),
        checked: z.boolean().nullish(),
      }),
      description:
        "A yes or no choice. Bind checked with $bindState; use visible on other fields to show them only when it is checked.",
    },
    Button: {
      props: z.object({
        label: z.string(),
        variant: z.enum(["primary", "secondary"]).nullish(),
      }),
      events: ["press"],
      description:
        "A button. Bind its press event to an action, such as submit_request on a request form.",
    },
  },
  actions: {
    submit_request: {
      params: z.object({
        title: z.string(),
        details: z.string().nullish(),
        // A team id: the page builder's rules list the customer's
        // (src/lib/generate.ts), and /api/requests refuses another.
        team: z.string().min(1),
        priority: z.enum(PRIORITIES).nullish(),
      }),
      description:
        "Files a work request. Each param reads its field from state, such as title: { $state: '/form/title' }. After the request is sent, the app writes { ok, message } to /form/result: show it with an Alert whose title and text read /form/result/message, visible when /form/result is set.",
    },
  },
});

// Where the submit_request handler writes its outcome: { ok, message }.
export const SUBMIT_RESULT_PATH = "/form/result";

export type Catalog = typeof catalog;
