// Generated from content/entities/location.json by npm run generate. Do not edit.
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { PendingButton } from "@/components/pending-button";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { config } from "@/lib/config";
import { listLocations } from "@/lib/entities/location";

import { addLocation } from "./actions";

export const metadata: Metadata = {
  title: "Locations",
};

const LABELS: Record<string, string> = {
  name: "Name",
  city: "City",
  kind: "Kind",
  openedOn: "Opened on",
  docks: "Docks",
};

type Props = {
  searchParams: Promise<{ refused?: string | string[] }>;
};

export default function LocationsPage({ searchParams }: Props) {
  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-semibold tracking-tight">{"Locations"}</h1>
      <Suspense
        fallback={<div className="h-48 animate-pulse rounded-xl bg-muted" />}
      >
        <Records searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Records({ searchParams }: Props) {
  await connection();
  const { refused } = await searchParams;
  const rows = await listLocations();

  return (
    <>
      {refused ? (
        <p role="alert" className="text-sm text-destructive">
          {refused === "password"
            ? "The admin password was refused. Check it, or try again later."
            : `It wasn't saved. Check ${LABELS[String(refused)] ?? "the form"}.`}
        </p>
      ) : null}
      <form action={addLocation} className="max-w-md space-y-4">
        <div className="space-y-1">
          <label htmlFor="name" className="text-sm font-medium">
            Name
          </label>
          <Input id="name" name="name" maxLength={120} required />
        </div>
        <div className="space-y-1">
          <label htmlFor="city" className="text-sm font-medium">
            City
          </label>
          <Input id="city" name="city" maxLength={80} required />
        </div>
        <div className="space-y-1">
          <label htmlFor="kind" className="text-sm font-medium">
            Kind
          </label>
          <NativeSelect id="kind" name="kind" defaultValue={"warehouse"}>
            <NativeSelectOption value="">Choose…</NativeSelectOption>
            <NativeSelectOption value={"warehouse"}>
              {"warehouse"}
            </NativeSelectOption>
            <NativeSelectOption value={"office"}>{"office"}</NativeSelectOption>
            <NativeSelectOption value={"store"}>{"store"}</NativeSelectOption>
          </NativeSelect>
        </div>
        <div className="space-y-1">
          <label htmlFor="openedOn" className="text-sm font-medium">
            Opened on
          </label>
          <Input id="openedOn" name="openedOn" type="date" />
        </div>
        <div className="space-y-1">
          <label htmlFor="docks" className="text-sm font-medium">
            Docks
          </label>
          <Input id="docks" name="docks" type="number" step="any" />
        </div>
        {config.isProduction ? (
          <div className="space-y-1">
            <label htmlFor="password" className="text-sm font-medium">
              Admin password
            </label>
            <Input id="password" name="password" type="password" required />
          </div>
        ) : null}
        <PendingButton label="Add" busy="Adding…" />
      </form>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{LABELS.name}</TableHead>
            <TableHead>{LABELS.city}</TableHead>
            <TableHead>{LABELS.kind}</TableHead>
            <TableHead>{LABELS.openedOn}</TableHead>
            <TableHead>{LABELS.docks}</TableHead>
            <TableHead>Added (UTC)</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id}>
              <TableCell className="max-w-80 break-words whitespace-normal">
                {row.name}
              </TableCell>
              <TableCell className="max-w-80 break-words whitespace-normal">
                {row.city}
              </TableCell>
              <TableCell className="max-w-80 break-words whitespace-normal">
                {row.kind ?? "—"}
              </TableCell>
              <TableCell className="max-w-80 break-words whitespace-normal">
                {row.openedOn ?? "—"}
              </TableCell>
              <TableCell className="max-w-80 break-words whitespace-normal">
                {row.docks ?? "—"}
              </TableCell>
              <TableCell className="text-muted-foreground tabular-nums">
                {row.createdAt.slice(0, 16).replace("T", " ")}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  );
}
