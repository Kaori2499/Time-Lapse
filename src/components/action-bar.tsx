import { Button } from "@/components/ui/button";

export const ActionBar = function ActionBar({
  busy,
  canEdit,
  onRefresh,
  onAddLayer,
}: {
  busy: boolean;
  canEdit: boolean;
  onRefresh: () => void;
  onAddLayer: () => void;
}) {
  return (
    <div className="mt-3 flex flex-col">
      <Button type="button" disabled={busy} onClick={onRefresh}>
        Refresh document info
      </Button>
      <Button
        type="button"
        variant="outline"
        className="mt-2"
        disabled={busy || !canEdit}
        onClick={onAddLayer}
      >
        Add empty layer
      </Button>
    </div>
  );
};
