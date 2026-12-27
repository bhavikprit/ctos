import { ApiError } from "@/lib/apiError";
import { Button } from "@/components/ui";

interface LoadStateProps {
  /** What is being loaded, as in "Transfer". */
  what: string;
  query: { isPending: boolean; error: Error | null; refetch: () => unknown };
}

/** Shown in place of a page until its data is there. */
export function LoadState({ what, query }: LoadStateProps) {
  if (query.isPending) {
    return <div className="flex items-center justify-center h-64 text-muted-foreground">Loading...</div>;
  }
  const isMissing = query.error instanceof ApiError && query.error.status === 404;
  return (
    <div role="alert" className="text-center py-16 space-y-4">
      <p className="text-muted-foreground">{isMissing ? `${what} not found` : query.error?.message}</p>
      {!isMissing && (
        <Button variant="outline" onClick={() => query.refetch()}>
          Try again
        </Button>
      )}
    </div>
  );
}

/** The reason something could not be saved. */
export function FormError({ error }: { error: Error | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-sm text-red-600">
      {error.message}
    </p>
  );
}
