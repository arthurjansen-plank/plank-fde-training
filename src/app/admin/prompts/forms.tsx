"use client";

import { useActionState, useId, type ReactNode } from "react";

import { PendingButton } from "@/components/pending-button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

import { addPrompt, saveSplit } from "./actions";

// The prompts page's two forms. After a refused submit both show what the
// person typed; the password is always typed again.

type VersionRow = {
  version: number;
  note: string;
  share: number;
  added: string;
};

export function SplitForm({
  versions,
  askPassword,
}: {
  versions: VersionRow[];
  askPassword: boolean;
}) {
  const [state, action] = useActionState(saveSplit, {});
  return (
    <form action={action} className="space-y-4">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Version</TableHead>
            <TableHead>Note</TableHead>
            <TableHead>Added (UTC)</TableHead>
            <TableHead className="text-right">Share (%)</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {versions.map(({ version, note, share, added }) => (
            <TableRow key={version}>
              <TableCell className="font-medium">{version}</TableCell>
              <TableCell className="max-w-64 break-words whitespace-normal">
                {note}
              </TableCell>
              <TableCell className="text-muted-foreground">{added}</TableCell>
              <TableCell className="text-right">
                <Input
                  name={`share-${version}`}
                  aria-label={`Share of version ${version}, in percent`}
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  inputMode="numeric"
                  defaultValue={state.values?.[version] ?? share}
                  className="inline-flex w-20 text-right tabular-nums"
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="text-sm text-muted-foreground">
        The shares must add up to 100. Give a version 100 to roll back to it.
      </p>
      <Submit
        error={state.error}
        askPassword={askPassword}
        label="Save the split"
        busy="Saving…"
      />
    </form>
  );
}

export function VersionForm({
  text,
  askPassword,
}: {
  text: string;
  askPassword: boolean;
}) {
  const [state, action] = useActionState(addPrompt, {});
  return (
    <form action={action} className="max-w-2xl space-y-4">
      <Field label="What changed">
        {(id) => (
          <Input
            id={id}
            name="note"
            defaultValue={state.values?.note}
            placeholder="End with a source line"
          />
        )}
      </Field>
      <Field label="Prompt">
        {(id) => (
          <Textarea
            id={id}
            name="text"
            rows={12}
            defaultValue={state.values?.text ?? text}
          />
        )}
      </Field>
      <p className="text-sm text-muted-foreground">
        A new version starts with 0% of the traffic.
      </p>
      <Submit
        error={state.error}
        askPassword={askPassword}
        label="Add version"
        busy="Adding…"
      />
    </form>
  );
}

// The end of both forms: the password where one is asked for, the button,
// and why the last submit was refused.
function Submit({
  error,
  askPassword,
  label,
  busy,
}: {
  error: string | undefined;
  askPassword: boolean;
  label: string;
  busy: string;
}) {
  return (
    <div className="space-y-4">
      {askPassword && (
        <Field label="Admin password">
          {(id) => (
            <Input
              id={id}
              name="password"
              type="password"
              autoComplete="current-password"
              className="max-w-xs"
            />
          )}
        </Field>
      )}
      <PendingButton label={label} busy={busy} />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children(id)}
    </div>
  );
}
