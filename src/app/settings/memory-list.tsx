import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { type Memory, MEMORY_KINDS, type MemoryKind } from "@/lib/memory";

import { forgetAllMemories, forgetMemory } from "./actions";

// On /settings: what WorkBot remembers about the visitor, one card per kind,
// with a Forget button per fact and one for all. Each button is a form bound
// to a Server Function, so it works without JavaScript too.

export const KIND_LABELS: Record<
  MemoryKind,
  { title: string; description: string }
> = {
  preference: {
    title: "Preferences",
    description: "How you like your answers.",
  },
  entity: {
    title: "Entities",
    description: "Your team, and the people and systems you work with.",
  },
  case: {
    title: "Cases",
    description: "The requests and problems you are working on.",
  },
};

const day = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function MemoryList({ memories }: { memories: Memory[] }) {
  if (memories.length === 0) {
    return (
      <div className="rounded-xl border border-dashed px-6 py-12 text-center">
        <h2 className="text-lg font-semibold">Nothing yet</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Tell the chat your team or how you like answers, and it shows up here.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <form action={forgetAllMemories} className="self-end">
        <Button type="submit" variant="destructive">
          Forget all
        </Button>
      </form>
      {MEMORY_KINDS.map((kind) => {
        const ofKind = memories.filter((m) => m.kind === kind);
        if (ofKind.length === 0) return null;
        return (
          <Card key={kind} data-kind={kind}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                {KIND_LABELS[kind].title}
                <Badge variant="secondary">{ofKind.length}</Badge>
              </CardTitle>
              <CardDescription>{KIND_LABELS[kind].description}</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="divide-y">
                {ofKind.map((memory) => (
                  <li
                    key={memory.id}
                    className="flex items-center justify-between gap-4 py-3"
                  >
                    <div>
                      <p className="text-sm">{memory.text}</p>
                      <p className="text-xs text-muted-foreground">
                        {day.format(memory.createdAt)}
                      </p>
                    </div>
                    <form action={forgetMemory.bind(null, memory.id)}>
                      <Button
                        type="submit"
                        variant="outline"
                        size="sm"
                        aria-label={`Forget: ${memory.text}`}
                      >
                        Forget
                      </Button>
                    </form>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
