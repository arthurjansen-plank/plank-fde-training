// Generated from content/entities/vendor.json by npm run generate. Do not edit.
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
import { Textarea } from "@/components/ui/textarea";
import { config } from "@/lib/config";
import { listVendors } from "@/lib/entities/vendor";

import { addVendor } from "./actions";

export const metadata: Metadata = {
  title: "Vendors",
};

const LABELS: Record<string, string> = {
  name: "Name",
  email: "Email",
  phone: "Phone",
  category: "Category",
  active: "Active",
  notes: "Notes",
};

type Props = {
  searchParams: Promise<{ refused?: string | string[] }>;
};

export default function VendorsPage({ searchParams }: Props) {
  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-semibold tracking-tight">{"Vendors"}</h1>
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
  const rows = await listVendors();

  return (
    <>
      {refused ? (
        <p role="alert" className="text-sm text-destructive">
          {refused === "password"
            ? "The admin password was refused. Check it, or try again later."
            : `It wasn't saved. Check ${LABELS[String(refused)] ?? "the form"}.`}
        </p>
      ) : null}
      <form action={addVendor} className="max-w-md space-y-4">
        <div className="space-y-1">
          <label htmlFor="name" className="text-sm font-medium">
            Name
          </label>
          <Input id="name" name="name" maxLength={120} required />
        </div>
        <div className="space-y-1">
          <label htmlFor="email" className="text-sm font-medium">
            Email
          </label>
          <Input
            id="email"
            name="email"
            type="email"
            maxLength={254}
            required
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="phone" className="text-sm font-medium">
            Phone
          </label>
          <Input id="phone" name="phone" maxLength={40} />
        </div>
        <div className="space-y-1">
          <label htmlFor="category" className="text-sm font-medium">
            Category
          </label>
          <NativeSelect id="category" name="category" defaultValue={"supplies"}>
            <NativeSelectOption value="">Choose…</NativeSelectOption>
            <NativeSelectOption value={"supplies"}>
              {"supplies"}
            </NativeSelectOption>
            <NativeSelectOption value={"services"}>
              {"services"}
            </NativeSelectOption>
            <NativeSelectOption value={"software"}>
              {"software"}
            </NativeSelectOption>
            <NativeSelectOption value={"logistics"}>
              {"logistics"}
            </NativeSelectOption>
          </NativeSelect>
        </div>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" id="active" name="active" defaultChecked />
          Active
        </label>
        <div className="space-y-1">
          <label htmlFor="notes" className="text-sm font-medium">
            Notes
          </label>
          <Textarea id="notes" name="notes" maxLength={2000} />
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
            <TableHead>{LABELS.email}</TableHead>
            <TableHead>{LABELS.phone}</TableHead>
            <TableHead>{LABELS.category}</TableHead>
            <TableHead>{LABELS.active}</TableHead>
            <TableHead>{LABELS.notes}</TableHead>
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
                {row.email}
              </TableCell>
              <TableCell className="max-w-80 break-words whitespace-normal">
                {row.phone ?? "—"}
              </TableCell>
              <TableCell className="max-w-80 break-words whitespace-normal">
                {row.category ?? "—"}
              </TableCell>
              <TableCell className="max-w-80 break-words whitespace-normal">
                {row.active ? "Yes" : "No"}
              </TableCell>
              <TableCell className="max-w-80 break-words whitespace-normal">
                {row.notes ?? "—"}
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
