import { Info } from "lucide-react";

/** Says that a page only shows what is planned, so nobody takes it for the real thing. */
export function PreviewNotice({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 p-3 rounded-lg border border-border bg-muted/50 text-sm text-muted-foreground">
      <Info className="w-4 h-4 mt-0.5 flex-shrink-0" />
      <span>
        <span className="font-medium text-foreground">Preview.</span> {children}
      </span>
    </p>
  );
}
