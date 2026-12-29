import type { DocumentData } from "@/lib/document-model";

// A read invoice and email, as the model would give them, for the document
// intake's tests (src/lib/documents.ts, /api/documents, the request page).

export const ACME_INVOICE: DocumentData["invoice"] = {
  vendor: "Acme Supplies Co.",
  vendor_email: null,
  vendor_phone: null,
  number: "INV-4471",
  dates: { issued: "2026-12-01", due: "2026-12-31", paid: null },
  currency: "USD",
  lines: [
    {
      description: "Printer paper, A4, 500 sheets (box of 5)",
      quantity: 25,
      unitPrice: 38,
      amount: 950,
    },
    {
      description: "Toner cartridge, HP 59A",
      quantity: 4,
      unitPrice: 112.5,
      amount: 450,
    },
  ],
  subtotal: 1400,
  tax: 151.35,
  total: 1551.35,
  terms: "Net 30",
};

export const DAMAGED_DELIVERY: DocumentData["email"] = {
  from: "marta.kowalski@brightpath-dental.example",
  to: ["support@workbot.example"],
  subject: "Order 88213 arrived damaged",
  intent: "complaint",
  actions: ["Replace the 2 damaged dental chairs before Thursday"],
  urgency: "high",
};

// The model's answers for one document: the kind, then the record with a
// confidence per field (tax doubtful).
export function scripted(
  kind: string,
  data: object,
  doubtful: Record<string, number> = {},
) {
  return [
    { say: JSON.stringify({ kind }) },
    {
      say: JSON.stringify({
        data,
        confidence: Object.keys(data).map((field) => ({
          field,
          score: doubtful[field] ?? 0.95,
        })),
      }),
    },
  ];
}
