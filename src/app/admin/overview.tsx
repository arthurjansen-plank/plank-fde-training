import { RequestsTable } from "@/app/requests/requests-table";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { STATUS_LABELS, STATUSES, type WorkRequest } from "@/lib/request-model";

// The admin overview: one card per status with its count, then the latest
// requests. It takes the list newest first, as listRequests returns it.

export const LATEST_COUNT = 5;

export function countByStatus(requests: WorkRequest[]) {
  return STATUSES.map((status) => ({
    status,
    count: requests.filter((request) => request.status === status).length,
  }));
}

export function Overview({ requests }: { requests: WorkRequest[] }) {
  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-3">
        {countByStatus(requests).map(({ status, count }) => (
          <Card key={status} data-status={status}>
            <CardHeader>
              <CardDescription>{STATUS_LABELS[status]}</CardDescription>
              <CardTitle className="text-3xl tabular-nums">{count}</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight">
          Latest requests
        </h2>
        <RequestsTable requests={requests.slice(0, LATEST_COUNT)} />
      </section>
    </div>
  );
}
