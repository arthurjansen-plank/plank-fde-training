// Values the app keeps on globalThis, so every route in one server process
// shares them. This file has no imports or exports, so its declarations are
// global.

// The in-memory list of work requests (src/lib/requests.ts), until Day 5.
// Only `declare var` adds a typed property to globalThis; let and const don't.
// eslint-disable-next-line no-var
declare var workbotRequests: import("@/lib/requests").WorkRequest[] | undefined;
