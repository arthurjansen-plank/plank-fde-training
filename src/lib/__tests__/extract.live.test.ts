import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Browser, chromium } from "playwright-core";

import { Email, Invoice, Letter } from "@/lib/document-model";
import { extract, fromPath, type ModelUse } from "@/lib/extract";
import { chatModel } from "@/lib/web-chat";

// The engine on the real small model: run with npm run test:live, never
// npm test. Chrome renders an invoice as a PDF and a form as a PNG, so the
// repository holds no binary files and the file paths are still exercised.

const INVOICE_HTML = `<body style="font:14px sans-serif;padding:40px">
<h1>Acme Supplies Co.</h1><p>400 Market St, Springfield</p>
<h2>INVOICE</h2>
<p>Invoice no.: INV-4471<br>Invoice date: December 1, 2026<br>Due date: December 31, 2026</p>
<p>Bill to: WorkBot Inc., 12 Harbor Rd</p>
<table border="1" cellpadding="6" style="border-collapse:collapse">
<tr><th>Item</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr>
<tr><td>Printer paper, A4 (box)</td><td>25</td><td>$38.00</td><td>$950.00</td></tr>
<tr><td>Toner, HP 59A</td><td>4</td><td>$112.50</td><td>$450.00</td></tr>
</table>
<p>Subtotal: $1,400.00<br>Sales tax (10.81%): $151.35<br><b>Total due: $1,551.35</b></p>
<p>Payment terms: Net 30</p></body>`;

const FORM_HTML = `<body style="font:18px sans-serif;padding:40px;width:700px">
<h1>Visitor registration</h1>
<table cellpadding="8">
<tr><td>Visitor name</td><td style="border-bottom:1px solid #000">Priya Raman</td></tr>
<tr><td>Company</td><td style="border-bottom:1px solid #000">Northwind Ltd</td></tr>
<tr><td>Host</td><td style="border-bottom:1px solid #000">Tom Becker</td></tr>
<tr><td>Date of visit</td><td style="border-bottom:1px solid #000">18 Dec 2026</td></tr>
<tr><td>Badge required</td><td style="border-bottom:1px solid #000">Yes</td></tr>
</table></body>`;

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch({ channel: "chrome", headless: true });
});
afterAll(() => browser?.close());

async function render(html: string, as: "pdf" | "png"): Promise<Uint8Array> {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.setContent(html);
  const bytes =
    as === "pdf"
      ? await page.pdf({ format: "A4" })
      : await page.screenshot({ fullPage: true });
  await page.close();
  return bytes;
}

const model = () => chatModel("small");
let dollars = 0;
const onUse = (u: ModelUse) => {
  dollars += u.dollars ?? 0;
};
afterAll(() => console.info(`extract live: $${dollars.toFixed(4)}`));

describe("extraction on the real small model", () => {
  it("reads an invoice from a PDF", async () => {
    const pdf = await render(INVOICE_HTML, "pdf");
    const { data, confidence, review } = await extract(
      { kind: "file", data: pdf, mediaType: "application/pdf" },
      Invoice,
      model(),
      { onUse },
    );
    console.info(JSON.stringify({ data, confidence, review }));
    expect(data.vendor).toMatch(/Acme Supplies/);
    expect(data.number).toBe("INV-4471");
    expect(data.dates.due).toBe("2026-12-31");
    expect(data.total).toBe(1551.35);
    expect(data.currency).toBe("USD");
  });

  it("reads a filled form from an image", async () => {
    const png = await render(FORM_HTML, "png");
    const { data } = await extract(
      { kind: "file", data: png, mediaType: "image/png" },
      Letter,
      model(),
      { onUse },
    );
    console.info(JSON.stringify(data));
    expect(
      data.fields.some((field) => /Priya Raman/.test(field.value ?? "")),
    ).toBe(true);
  });

  it("reads the damaged-delivery email as a high-urgency complaint", async () => {
    const source = await fromPath("content/eval/documents/email-1.txt");
    const { data } = await extract(source, Email, model(), { onUse });
    expect(data.intent).toBe("complaint");
    expect(data.urgency).toBe("high");
  });
});
