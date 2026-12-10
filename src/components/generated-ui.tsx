"use client";

import { createStateStore, type Spec } from "@json-render/core";
import {
  defineRegistry,
  JSONUIProvider,
  Renderer,
  useBoundProp,
} from "@json-render/react";
import { cn } from "cn";
import { Children, type ReactNode, useEffect, useRef, useState } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { catalog } from "@/lib/catalog";
import { submitRequest } from "@/lib/submit-request";

// Draws a generated page (a json-render spec) with one React component per
// catalog entry, built from the shadcn primitives. Charts are small SVG and
// CSS, with no chart library. While the page streams, any prop may still be
// missing (its state not sent yet), so every component reads defensively.

type Tone = "neutral" | "info" | "success" | "warning" | "danger";

const TONE_TEXT: Record<Tone, string> = {
  neutral: "text-foreground",
  info: "text-sky-700 dark:text-sky-400",
  success: "text-emerald-700 dark:text-emerald-400",
  warning: "text-amber-700 dark:text-amber-400",
  danger: "text-destructive",
};

const TONE_BADGE: Record<Tone, string> = {
  neutral: "bg-muted text-foreground",
  info: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  success:
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  warning: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  danger: "bg-destructive/10 text-destructive",
};

// Chart colors, in order: one per slice or series.
const COLORS = [
  "var(--color-chart-1, #2563eb)",
  "var(--color-chart-2, #16a34a)",
  "var(--color-chart-3, #d97706)",
  "var(--color-chart-4, #9333ea)",
  "var(--color-chart-5, #dc2626)",
  "#0891b2",
];

const GAP = { sm: "gap-2", md: "gap-4", lg: "gap-6" } as const;
const COLUMNS = {
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-3",
  4: "sm:grid-cols-2 lg:grid-cols-4",
} as const;

type Point = { label: string; value: number };

// Arrays arrive through state, possibly after the element that reads them.
const list = <T,>(value: T[] | null | undefined): T[] =>
  Array.isArray(value) ? value : [];

const points = (value: Point[] | null | undefined): Point[] =>
  list(value).filter((p) => p && typeof p.value === "number");

function ChartFrame(props: { title: string; children: ReactNode }) {
  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="text-sm font-medium">{props.title}</figcaption>
      {props.children}
    </figure>
  );
}

function Empty() {
  return (
    <div className="h-24 animate-pulse rounded-lg bg-muted" aria-busy="true" />
  );
}

function BarChart(props: { title: string; data: Point[] }) {
  const max = Math.max(1, ...props.data.map((p) => p.value));
  return (
    <ChartFrame title={props.title}>
      {props.data.length === 0 ? (
        <Empty />
      ) : (
        <ul className="flex flex-col gap-2">
          {props.data.map((p, i) => (
            <li key={`${p.label}-${i}`} className="flex items-center gap-3">
              <span className="w-24 shrink-0 truncate text-sm text-muted-foreground">
                {p.label}
              </span>
              <span className="h-3 flex-1 rounded bg-muted">
                <span
                  className="block h-3 rounded"
                  style={{
                    width: `${(p.value / max) * 100}%`,
                    background: COLORS[0],
                  }}
                />
              </span>
              <span className="w-10 text-right text-sm tabular-nums">
                {p.value}
              </span>
            </li>
          ))}
        </ul>
      )}
    </ChartFrame>
  );
}

function LineChart(props: { title: string; data: Point[] }) {
  const { data } = props;
  const width = 320;
  const height = 120;
  const max = Math.max(1, ...data.map((p) => p.value));
  const x = (i: number) =>
    data.length < 2 ? width / 2 : (i / (data.length - 1)) * width;
  const y = (v: number) => height - (v / max) * (height - 8) - 4;
  return (
    <ChartFrame title={props.title}>
      {data.length < 2 ? (
        <Empty />
      ) : (
        <div className="flex flex-col gap-1">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-32 w-full"
            preserveAspectRatio="none"
            role="img"
            aria-label={props.title}
          >
            <polyline
              fill="none"
              stroke={COLORS[0]}
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
              points={data.map((p, i) => `${x(i)},${y(p.value)}`).join(" ")}
            />
          </svg>
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{data[0].label}</span>
            <span>{data.at(-1)?.label}</span>
          </div>
        </div>
      )}
    </ChartFrame>
  );
}

function PieChart(props: { title: string; data: Point[] }) {
  const total = props.data.reduce((sum, p) => sum + Math.max(0, p.value), 0);
  const radius = 15.9155; // a circle of circumference 100
  // Each slice's share of the circle, and where it starts.
  const shares = props.data.map((p) =>
    total === 0 ? 0 : (Math.max(0, p.value) / total) * 100,
  );
  const starts = shares.map((_, i) =>
    shares.slice(0, i).reduce((sum, share) => sum + share, 0),
  );
  return (
    <ChartFrame title={props.title}>
      {total === 0 ? (
        <Empty />
      ) : (
        <div className="flex items-center gap-6">
          <svg
            viewBox="0 0 42 42"
            className="size-28 shrink-0 -rotate-90"
            role="img"
            aria-label={props.title}
          >
            {props.data.map((p, i) => (
              <circle
                key={`${p.label}-${i}`}
                cx={21}
                cy={21}
                r={radius}
                fill="none"
                stroke={COLORS[i % COLORS.length]}
                strokeWidth={8}
                strokeDasharray={`${shares[i]} ${100 - shares[i]}`}
                strokeDashoffset={-starts[i]}
              />
            ))}
          </svg>
          <ul className="flex flex-col gap-1 text-sm">
            {props.data.map((p, i) => (
              <li key={`${p.label}-${i}`} className="flex items-center gap-2">
                <span
                  className="size-2.5 rounded-full"
                  style={{ background: COLORS[i % COLORS.length] }}
                />
                {p.label}
                <span className="text-muted-foreground tabular-nums">
                  {p.value}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </ChartFrame>
  );
}

function GeneratedTabs(props: {
  tabs: { id: string; label: string }[];
  active: string | null | undefined;
  binding: string | undefined;
  children: ReactNode;
}) {
  const tabs = list(props.tabs);
  const [active, setActive] = useBoundProp(
    props.active ?? undefined,
    props.binding,
  );
  const [local, setLocal] = useState(tabs[0]?.id);
  const value = (props.binding ? active : local) ?? tabs[0]?.id;
  const panels = Children.toArray(props.children);
  return (
    <Tabs
      value={value}
      onValueChange={(next) => {
        if (typeof next !== "string") return;
        if (props.binding) setActive(next);
        else setLocal(next);
      }}
    >
      <TabsList>
        {tabs.map((tab) => (
          <TabsTrigger key={tab.id} value={tab.id}>
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabs.map((tab, i) => (
        <TabsContent key={tab.id} value={tab.id} className="pt-2">
          {panels[i]}
        </TabsContent>
      ))}
    </Tabs>
  );
}

// What a cell shows: text as it is, numbers with separators.
const cell = (value: unknown) =>
  typeof value === "number"
    ? value.toLocaleString("en-US")
    : String(value ?? "");

export const { registry, handlers: registryHandlers } = defineRegistry(
  catalog,
  {
    components: {
      Page: ({ props, children }) => (
        <section className="flex flex-col gap-6">
          <header className="flex flex-col gap-1">
            <h2 className="text-2xl font-semibold tracking-tight">
              {props.title}
            </h2>
            {props.description && (
              <p className="text-muted-foreground">{props.description}</p>
            )}
          </header>
          {children}
        </section>
      ),
      Stack: ({ props, children }) => (
        <div
          className={cn(
            "flex",
            props.direction === "horizontal"
              ? "flex-wrap items-center"
              : "flex-col",
            GAP[props.gap ?? "md"],
          )}
        >
          {children}
        </div>
      ),
      Grid: ({ props, children }) => (
        <div
          className={cn(
            "grid grid-cols-1 gap-4",
            COLUMNS[props.columns as 2 | 3 | 4] ?? COLUMNS[2],
          )}
        >
          {children}
        </div>
      ),
      Card: ({ props, children }) => (
        <Card>
          {(props.title || props.description) && (
            <CardHeader>
              {props.title && <CardTitle>{props.title}</CardTitle>}
              {props.description && (
                <CardDescription>{props.description}</CardDescription>
              )}
            </CardHeader>
          )}
          <CardContent className="flex flex-col gap-4">{children}</CardContent>
        </Card>
      ),
      Heading: ({ props }) =>
        props.level === "3" ? (
          <h4 className="text-base font-semibold">{props.text}</h4>
        ) : (
          <h3 className="text-lg font-semibold">{props.text}</h3>
        ),
      Text: ({ props }) => (
        <p className={cn("text-sm", props.muted && "text-muted-foreground")}>
          {props.text}
        </p>
      ),
      Metric: ({ props }) => (
        <Card size="sm">
          <CardContent className="flex flex-col gap-1">
            <span className="text-sm text-muted-foreground">{props.label}</span>
            <span
              className={cn(
                "text-3xl font-semibold tabular-nums",
                TONE_TEXT[props.tone ?? "neutral"],
              )}
            >
              {props.value === undefined || props.value === null
                ? "…"
                : cell(props.value)}
            </span>
            {props.hint && (
              <span className="text-xs text-muted-foreground">
                {props.hint}
              </span>
            )}
          </CardContent>
        </Card>
      ),
      Progress: ({ props }) => {
        const percent =
          props.max > 0
            ? Math.min(100, Math.round((props.value / props.max) * 100))
            : 0;
        return (
          <div className="flex flex-col gap-2">
            <div className="flex justify-between text-sm">
              <span>{props.label}</span>
              <span className="text-muted-foreground tabular-nums">
                {props.value} of {props.max} · {percent}%
              </span>
            </div>
            <Progress value={percent} aria-label={props.label} />
          </div>
        );
      },
      Badge: ({ props }) => (
        <Badge className={TONE_BADGE[props.tone]}>{props.text}</Badge>
      ),
      Alert: ({ props }) => (
        <Alert
          variant={props.tone === "danger" ? "destructive" : "default"}
          className={cn(props.tone !== "danger" && TONE_TEXT[props.tone])}
        >
          <AlertTitle>{props.title}</AlertTitle>
          {props.text && <AlertDescription>{props.text}</AlertDescription>}
        </Alert>
      ),
      Table: ({ props }) => {
        const columns = list(props.columns);
        const rows = list(props.rows);
        return (
          <Table>
            {props.caption && <TableCaption>{props.caption}</TableCaption>}
            <TableHeader>
              <TableRow>
                {columns.map((c) => (
                  <TableHead key={c.key}>{c.label}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row, i) => (
                <TableRow key={i}>
                  {columns.map((c) => (
                    <TableCell key={c.key}>{cell(row?.[c.key])}</TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        );
      },
      BarChart: ({ props }) => (
        <BarChart title={props.title} data={points(props.data)} />
      ),
      LineChart: ({ props }) => (
        <LineChart title={props.title} data={points(props.data)} />
      ),
      PieChart: ({ props }) => (
        <PieChart title={props.title} data={points(props.data)} />
      ),
      Timeline: ({ props }) => (
        <ol className="flex flex-col gap-4 border-l pl-4">
          {list(props.items).map((item, i) => (
            <li key={`${item.date}-${i}`} className="relative flex flex-col">
              <span
                className={cn(
                  "absolute top-1.5 -left-[1.3rem] size-2.5 rounded-full border-2 border-background",
                  item.tone && item.tone !== "neutral"
                    ? TONE_BADGE[item.tone]
                    : "bg-foreground",
                )}
              />
              <time className="text-xs text-muted-foreground">{item.date}</time>
              <span className="text-sm font-medium">{item.title}</span>
              {item.text && (
                <span className="text-sm text-muted-foreground">
                  {item.text}
                </span>
              )}
            </li>
          ))}
        </ol>
      ),
      Tabs: ({ props, bindings, children }) => (
        <GeneratedTabs
          tabs={props.tabs}
          active={props.active}
          binding={bindings?.active}
        >
          {children}
        </GeneratedTabs>
      ),
      Form: ({ props, children }) => (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => event.preventDefault()}
        >
          {props.title && (
            <h3 className="text-lg font-semibold">{props.title}</h3>
          )}
          {children}
        </form>
      ),
      Input: ({ props, bindings }) => {
        const [value, setValue] = useBoundProp(
          props.value ?? undefined,
          bindings?.value,
        );
        return (
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            {props.label}
            <Input
              value={value ?? ""}
              placeholder={props.placeholder ?? undefined}
              onChange={(event) => setValue(event.target.value)}
            />
          </label>
        );
      },
      Textarea: ({ props, bindings }) => {
        const [value, setValue] = useBoundProp(
          props.value ?? undefined,
          bindings?.value,
        );
        return (
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            {props.label}
            <Textarea
              value={value ?? ""}
              placeholder={props.placeholder ?? undefined}
              onChange={(event) => setValue(event.target.value)}
            />
          </label>
        );
      },
      Select: ({ props, bindings }) => {
        const [value, setValue] = useBoundProp(
          props.value ?? undefined,
          bindings?.value,
        );
        return (
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            {props.label}
            <NativeSelect
              className="w-full"
              value={value ?? ""}
              onChange={(event) => setValue(event.target.value)}
            >
              <NativeSelectOption value="" disabled>
                Choose…
              </NativeSelectOption>
              {list(props.options).map((o) => (
                <NativeSelectOption key={o.value} value={o.value}>
                  {o.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
        );
      },
      Checkbox: ({ props, bindings }) => {
        const [checked, setChecked] = useBoundProp(
          props.checked ?? undefined,
          bindings?.checked,
        );
        return (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={checked ?? false}
              onChange={(event) => setChecked(event.target.checked)}
            />
            {props.label}
          </label>
        );
      },
      Button: ({ props, emit, loading }) => (
        <Button
          type="button"
          className="w-fit"
          variant={props.variant === "secondary" ? "outline" : "default"}
          disabled={loading}
          onClick={() => emit("press")}
        >
          {props.label}
        </Button>
      ),
    },
    actions: {
      // Files the form's values through /api/requests and writes the outcome,
      // { ok, message }, to /form/result for the page's Alert.
      submit_request: async (params, setState) => {
        const result = await submitRequest(params);
        setState((prev) => ({
          ...prev,
          form: {
            ...(prev.form as Record<string, unknown> | undefined),
            result,
          },
        }));
      },
    },
  },
);

// The state leaves (plain objects are walked; arrays and values are leaves)
// whose value differs from the last copy, as JSON Pointer paths to values.
// It records each new value in `copied`.
export function changedLeaves(
  state: Record<string, unknown>,
  copied: Map<string, string>,
): Record<string, unknown> {
  const changes: Record<string, unknown> = {};
  const walk = (value: unknown, path: string) => {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      for (const [key, child] of Object.entries(value)) {
        walk(child, `${path}/${key}`);
      }
      return;
    }
    const json = JSON.stringify(value);
    if (copied.get(path) === json) return;
    copied.set(path, json);
    changes[path] = structuredClone(value);
  };
  walk(state, "");
  return changes;
}

// A generated page with its own state. The store is created once, from the
// spec's state; an effect copies the spec's state into it whenever the spec
// changes, so state that streams in after the element that reads it still
// shows up. It copies only the leaves a patch changed, so a field someone
// already typed in keeps its value while the rest of the page streams.
export function GeneratedUI({
  spec,
  loading = false,
}: {
  spec: Spec | null;
  loading?: boolean;
}) {
  const [store] = useState(() => createStateStore(spec?.state ?? {}));

  // What the effect last copied, per state leaf (as JSON), so a patch writes
  // only the leaves it changed and keeps what someone typed in the others.
  const copied = useRef(new Map<string, string>());
  useEffect(() => {
    const state = spec?.state;
    if (!state) return;
    const changes = changedLeaves(state, copied.current);
    if (Object.keys(changes).length > 0) store.update(changes);
  }, [spec, store]);

  const [handlers] = useState(() =>
    registryHandlers(
      () => (updater) => {
        const next = updater(store.getSnapshot());
        store.update(
          Object.fromEntries(
            Object.entries(next).map(([key, value]) => [`/${key}`, value]),
          ),
        );
      },
      () => store.getSnapshot(),
    ),
  );

  if (!spec?.root) return null;
  return (
    <JSONUIProvider registry={registry} store={store} handlers={handlers}>
      <Renderer spec={spec} registry={registry} loading={loading} />
    </JSONUIProvider>
  );
}
