import { PriorityBadge, StatusBadge } from "@/components/request-badges";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatFiledAt } from "@/lib/format";
import { TEAM_LABELS } from "@/lib/customer";
import { type WorkRequest } from "@/lib/request-model";

// One request in full, on /requests/<id>: its title, badges for team,
// priority and status, the details, and when it was filed.

export function RequestDetail({ request }: { request: WorkRequest }) {
  return (
    <article className="space-y-6">
      <div className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight break-words">
          {request.title}
        </h1>
        <div className="flex flex-wrap gap-2">
          <Badge variant="outline" data-badge="team">
            {TEAM_LABELS[request.team]}
          </Badge>
          <PriorityBadge priority={request.priority} />
          <StatusBadge status={request.status} />
        </div>
        <p className="text-sm text-muted-foreground">
          Filed {formatFiledAt(request.createdAt)} UTC
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Details</CardTitle>
        </CardHeader>
        <CardContent>
          {request.details ? (
            <p className="break-words whitespace-pre-wrap">{request.details}</p>
          ) : (
            <p className="text-muted-foreground">No details given.</p>
          )}
        </CardContent>
      </Card>
    </article>
  );
}
