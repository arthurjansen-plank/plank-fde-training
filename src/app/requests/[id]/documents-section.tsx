import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { KIND_NAMES, type StoredDocument } from "@/lib/documents";
import { formatFiledAt } from "@/lib/format";

import { DocumentFields } from "./document-fields";

// On /requests/<id>, under the request: the documents it was filed from,
// each with its kind, its name, when it was read, how many fields to check
// and the record (DocumentFields). Nothing shows for a request typed in.
export function DocumentsSection({
  documents,
}: {
  documents: StoredDocument[];
}) {
  if (documents.length === 0) return null;
  return (
    <Card aria-label="Documents">
      <CardHeader>
        <CardTitle>Documents</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {documents.map((document) => (
          <section
            key={document.id}
            aria-label={document.name}
            className="space-y-3 rounded-lg border p-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-semibold break-all">{document.name}</h3>
              <p className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
                <b className="text-foreground">{KIND_NAMES[document.kind]}</b>
                <span>
                  Read {formatFiledAt(document.createdAt.toISOString())} UTC
                </span>
                <span>
                  {document.review.length === 0 ? (
                    "Nothing to check"
                  ) : (
                    <>
                      <b className="text-foreground">
                        {document.review.length}
                      </b>{" "}
                      to check
                    </>
                  )}
                </span>
              </p>
            </div>
            <DocumentFields
              data={document.data}
              confidence={document.confidence}
              review={document.review}
            />
          </section>
        ))}
      </CardContent>
    </Card>
  );
}
