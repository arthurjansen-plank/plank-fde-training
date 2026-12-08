// Values the app keeps on globalThis, so every route in one server process
// shares them. This file has no imports or exports, so its declarations are
// global.

// The database connection (src/lib/db.ts), opened on the first query.
// Only `declare var` adds a typed property to globalThis; let and const don't.
// eslint-disable-next-line no-var
declare var workbotDb:
  | Promise<{
      query(
        text: string,
        params: unknown[],
      ): Promise<Record<string, unknown>[]>;
    }>
  | undefined;
