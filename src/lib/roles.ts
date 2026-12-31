import { AsyncLocalStorage } from "node:async_hooks";

import type { Role } from "@/lib/auth";

// Who may call a tool: the lowest role that may. "public" is no one signed in.
// The request context says who is calling, so a tool doesn't take it as input
// (the model writes the input).

// Weakest first: each access includes the ones before it.
const ACCESS = ["public", "viewer", "agent", "admin"] as const;
export type Access = "public" | Role;

export function allows(role: Access, access: Access): boolean {
  return ACCESS.indexOf(role) >= ACCESS.indexOf(access);
}

const context = new AsyncLocalStorage<Access>();

export function withRole<T>(role: Access, fn: () => T): T {
  return context.run(role, fn);
}

// "public" outside withRole: a forgotten role fails closed.
export function currentRole(): Access {
  return context.getStore() ?? "public";
}

// For the CLIs: whoever runs them already has the database and the keys.
export function asOperator<T>(fn: () => T): T {
  return withRole("admin", fn);
}
