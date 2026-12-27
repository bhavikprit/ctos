import {
  CheckCircle2,
  Clock,
  Droplets,
  FileText,
  Pause,
  Play,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import type { TransferStatus } from "@/lib/transferRules";
import { cn } from "@/lib/utils";

export const TRANSFER_STATUS: Record<TransferStatus, { label: string; className: string; icon: LucideIcon }> = {
  PLANNED: { label: "Planned", className: "bg-slate-100 text-slate-700", icon: Clock },
  AWAITING_CHECKLIST: { label: "Awaiting Checklist", className: "bg-amber-100 text-amber-800", icon: FileText },
  READY: { label: "Ready", className: "bg-emerald-100 text-emerald-800", icon: CheckCircle2 },
  IN_PROGRESS: { label: "In Progress", className: "bg-blue-100 text-blue-800", icon: Play },
  PAUSED: { label: "Paused", className: "bg-amber-100 text-amber-800", icon: Pause },
  COMPLETING: { label: "Completing", className: "bg-teal-100 text-teal-800", icon: Droplets },
  PENDING_CLOSURE: { label: "Pending Closure", className: "bg-cyan-100 text-cyan-800", icon: FileText },
  COMPLETED: { label: "Completed", className: "bg-green-100 text-green-800", icon: CheckCircle2 },
  TERMINATED: { label: "Terminated", className: "bg-red-100 text-red-800", icon: XCircle },
};

export function TransferStatusBadge({ status }: { status: TransferStatus }) {
  const { label, className } = TRANSFER_STATUS[status];
  return (
    <span className={cn("inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold", className)}>
      {label}
    </span>
  );
}
