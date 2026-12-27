import Link from "next/link";
import { ArrowLeft } from "lucide-react";

interface SubPageHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** The page this one belongs to. */
  backHref: string;
  backLabel: string;
  actions?: React.ReactNode;
}

export function SubPageHeader({ title, description, backHref, backLabel, actions }: SubPageHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-2 sm:gap-4 min-w-0">
        <Link
          href={backHref}
          aria-label={backLabel}
          title={backLabel}
          className="p-2 rounded-lg hover:bg-muted transition-colors print:hidden"
        >
          <ArrowLeft className="w-5 h-5 text-muted-foreground" />
        </Link>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-foreground">{title}</h1>
          {description && <p className="text-sm text-muted-foreground mt-0.5">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3 print:hidden">{actions}</div>}
    </div>
  );
}
