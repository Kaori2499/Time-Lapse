import { FileImageIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import type { DocumentSummary } from "@/photoshop";

const EmptyDocument = function EmptyDocument() {
  return (
    <Empty className="border border-dashed p-4">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FileImageIcon />
        </EmptyMedia>
        <EmptyTitle>No document open</EmptyTitle>
        <EmptyDescription>
          Open a Photoshop document to test the plugin.
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
};

const LoadingDocument = function LoadingDocument() {
  return (
    <Card size="sm">
      <CardHeader>
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-3 w-24" />
      </CardHeader>
      <CardContent className="flex flex-col">
        <Skeleton className="h-3 w-full" />
        <Skeleton className="mt-2 h-3 w-2/3" />
      </CardContent>
    </Card>
  );
};

const DocumentSummaryCard = function DocumentSummaryCard({
  summary,
}: {
  summary: DocumentSummary;
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{summary.name}</CardTitle>
        <CardDescription>Active Photoshop document</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col">
        <div className="flex items-center justify-between">
          <span className="text-muted-foreground">Size</span>
          <Badge variant="secondary">
            {summary.width ?? "?"} × {summary.height ?? "?"}
          </Badge>
        </div>
        <div className="mt-2 flex items-center justify-between">
          <span className="text-muted-foreground">Layers</span>
          <Badge variant="outline">{summary.layerCount ?? "?"}</Badge>
        </div>
      </CardContent>
    </Card>
  );
};

export const DocumentCard = function DocumentCard({
  summary,
  hasDocument,
}: {
  summary: DocumentSummary | null;
  hasDocument: boolean;
}) {
  if (!hasDocument) {
    return <EmptyDocument />;
  }
  if (!summary) {
    return <LoadingDocument />;
  }
  return <DocumentSummaryCard summary={summary} />;
};
