// The knowledge base's sections, each a folder of content/knowledge/. No file
// or database code here, so any module can import them, the browser's too.
// Who may read which is decided where the tools are built.
export const SECTIONS = ["policies", "manuals", "it", "faq", "people"] as const;
export type Section = (typeof SECTIONS)[number];
