import { Alert, AlertDescription } from "@/components/ui/alert";

export const StatusLine = function StatusLine({
  message,
  error,
}: {
  message: string;
  error: boolean;
}) {
  return (
    <Alert variant={error ? "destructive" : "default"}>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
};
