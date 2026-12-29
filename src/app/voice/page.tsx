import type { Metadata } from "next";

import { SiteHeader } from "@/components/site-header";
import { VoiceLine } from "@/components/voice-line";
import { customer, TEAM_LABELS } from "@/lib/customer";

export const metadata: Metadata = {
  title: "Voice line",
  description: `Describe a problem out loud; ${customer.assistant} asks a question or two, then files a request.`,
};

// The support voice line. The page is static; the call runs in the browser
// (speech recognition and synthesis) and each turn goes to /api/voice.
export default function VoicePage() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-12">
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">Voice line</h1>
          <p className="text-muted-foreground">
            Describe the problem out loud. {customer.assistant} asks a question
            or two, then files a request. Works best in Chrome, with headphones.
          </p>
        </div>
        <VoiceLine assistant={customer.assistant} teamLabels={TEAM_LABELS} />
      </main>
    </div>
  );
}
