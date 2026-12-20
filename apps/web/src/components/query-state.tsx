import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage } from "@/lib/http";

/** Loading skeleton or error message for a query; renders nothing once data is there. */
export function QueryState({ isLoading, error }: { isLoading: boolean; error: unknown }) {
  if (error) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{errorMessage(error)}</AlertDescription>
      </Alert>
    );
  }
  if (isLoading) return <Skeleton className="h-40 w-full" />;
  return null;
}
