import { Button } from "@/components/ui/button";
import {
  nextStatuses,
  STATUS_LABELS,
  type WorkRequest,
} from "@/lib/request-model";

import { changeStatus } from "./actions";

// On /requests/<id>: one button for each status the request can move to.
// Each is a form bound to the changeStatus Server Action, so it works
// without JavaScript too.

export function StatusButtons({ request }: { request: WorkRequest }) {
  return (
    <section className="space-y-2" aria-label="Change status">
      <p className="text-sm font-medium">Move to</p>
      <div className="flex flex-wrap gap-2">
        {nextStatuses(request.status).map((status) => (
          <form
            key={status}
            action={changeStatus.bind(null, request.id, status)}
          >
            <Button type="submit" variant="outline" data-status={status}>
              {STATUS_LABELS[status]}
            </Button>
          </form>
        ))}
      </div>
    </section>
  );
}
