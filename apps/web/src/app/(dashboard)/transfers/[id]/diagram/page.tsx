"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import {
  Ship,
  Cylinder,
  Truck,
  ArrowRight,
  Droplets,
  Gauge,
  Activity,
  ChevronRight,
} from "lucide-react";
import { LoadState, SubPageHeader } from "@/components/common";
import { TRANSFER_STATUS } from "@/components/transfers/TransferStatusBadge";
import { useTransfer } from "@/hooks";
import { endLabel, formatDateTime, progressPct } from "@/lib/transferDisplay";
import { formatNumber, type TransferStatus } from "@/lib/transferRules";
import type { TransferDetail } from "@/lib/types";

const STATUS_COLORS: Record<TransferStatus, { line: string; glow: string }> = {
  PLANNED: { line: "border-slate-300", glow: "" },
  AWAITING_CHECKLIST: { line: "border-amber-400", glow: "" },
  READY: { line: "border-emerald-400", glow: "" },
  IN_PROGRESS: { line: "border-blue-500", glow: "shadow-blue-500/20 shadow-lg" },
  PAUSED: { line: "border-amber-500", glow: "" },
  COMPLETING: { line: "border-teal-400", glow: "" },
  PENDING_CLOSURE: { line: "border-cyan-400", glow: "" },
  COMPLETED: { line: "border-green-400", glow: "" },
  TERMINATED: { line: "border-red-500", glow: "" },
};

/** One end of the pipeline: a ship, a tank, or whatever the product leaves in. */
function TransferEnd({ transfer, end, line }: { transfer: TransferDetail; end: "source" | "dest"; line: string }) {
  const type = end === "source" ? transfer.sourceType : transfer.destType;
  const berth = transfer.parcel?.vesselCall.berth;
  const Icon = type === "vessel" ? Ship : type === "tank" ? Cylinder : Truck;
  return (
    <div className="w-full md:flex-1 md:max-w-[240px]">
      <div className={`p-4 sm:p-6 rounded-xl border-2 ${line} text-center`}>
        <div className="w-14 h-14 rounded-full bg-blue-50 flex items-center justify-center mx-auto mb-3">
          <Icon className="w-7 h-7 text-blue-500" />
        </div>
        <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">
          {end === "source" ? "Source" : "Destination"}
        </p>
        <p className="text-lg font-bold text-foreground">{endLabel(transfer, end)}</p>
        {type === "vessel" && berth && <p className="text-xs text-muted-foreground mt-1">{berth.name}</p>}
      </div>
    </div>
  );
}

export default function TransferDiagramPage() {
  const { id: transferId } = useParams<{ id: string }>();
  const query = useTransfer(transferId);
  if (!query.data) return <LoadState what="Transfer" query={query} />;
  const transfer = query.data;

  const statusColors = STATUS_COLORS[transfer.status];
  const isActive = transfer.status === "IN_PROGRESS";
  const progress = progressPct(transfer);

  return (
    <div className="space-y-6">
      <SubPageHeader
        title="Transfer Diagram"
        description={transfer.transferNumber}
        backHref={`/transfers/${transferId}`}
        backLabel="Back to transfer"
      />

      {/* Diagram visualization */}
      <div className={`bg-white rounded-xl border-2 ${statusColors.line} ${statusColors.glow} p-4 sm:p-8 overflow-hidden`}>
        {/* Flow direction bar */}
        {isActive && (
          <div className="mb-6 flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-blue-500 animate-ping" />
            <p className="text-xs font-semibold text-blue-600 uppercase tracking-wider">Live Transfer</p>
          </div>
        )}

        {/* Main diagram: Source → Pipeline → Destination */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <TransferEnd transfer={transfer} end="source" line={statusColors.line} />

          {/* Pipeline connection */}
          <div className="w-full md:flex-1 flex flex-col items-center gap-3 md:min-w-[200px]">
            {/* Flow arrows */}
            <div className="w-full relative">
              <div className={`h-1 w-full rounded-full ${isActive ? "bg-blue-200" : "bg-muted"} relative overflow-hidden`}>
                {isActive && (
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-blue-500 to-transparent animate-slide" />
                )}
              </div>
              <div className="absolute top-1/2 right-0 -translate-y-1/2">
                <ArrowRight className={`w-5 h-5 ${isActive ? "text-blue-500" : "text-muted-foreground"}`} />
              </div>
            </div>

            {/* Pipeline metrics */}
            <div className="grid grid-cols-3 gap-3 w-full">
              <div className="text-center p-3 bg-muted/30 rounded-lg">
                <Gauge className="w-4 h-4 text-blue-500 mx-auto mb-1" />
                <p className="text-xs text-muted-foreground">Flow Rate</p>
                <p className="text-sm font-bold">
                  {transfer.flowRateM3h ? `${formatNumber(transfer.flowRateM3h)} m³/h` : "—"}
                </p>
              </div>
              <div className="text-center p-3 bg-muted/30 rounded-lg">
                <Droplets className="w-4 h-4 text-emerald-500 mx-auto mb-1" />
                <p className="text-xs text-muted-foreground">Transferred</p>
                <p className="text-sm font-bold">{formatNumber(transfer.actualVolume ?? 0)} m³</p>
              </div>
              <div className="text-center p-3 bg-muted/30 rounded-lg">
                <Activity className="w-4 h-4 text-purple-500 mx-auto mb-1" />
                <p className="text-xs text-muted-foreground">Progress</p>
                <p className="text-sm font-bold">{progress}%</p>
              </div>
            </div>

            {/* Progress bar */}
            <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-1000 ${
                  isActive ? "bg-blue-500" : transfer.status === "COMPLETED" ? "bg-green-500" : "bg-slate-300"
                }`}
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          <TransferEnd transfer={transfer} end="dest" line={statusColors.line} />
        </div>

        {/* Transfer info bar */}
        <div className="mt-6 pt-6 border-t border-border grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <p className="text-xs text-muted-foreground">Product</p>
            <p className="text-sm font-medium">{transfer.parcel?.product?.name || "—"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Planned Volume</p>
            <p className="text-sm font-medium">{formatNumber(transfer.plannedVolume)} m³</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Status</p>
            <p className={`text-sm font-semibold ${
              isActive ? "text-blue-600" : transfer.status === "COMPLETED" ? "text-green-600" : "text-foreground"
            }`}>{TRANSFER_STATUS[transfer.status].label}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Started</p>
            <p className="text-sm font-medium">{formatDateTime(transfer.startTime)}</p>
          </div>
        </div>
      </div>

      {/* Quick links */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Link
          href={`/transfers/${transferId}`}
          className="flex items-center justify-between p-4 bg-white rounded-xl border border-border hover:shadow-md transition-all group"
        >
          <span className="text-sm font-medium text-foreground">Transfer Detail</span>
          <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />
        </Link>
        <Link
          href={`/transfers/${transferId}/isgott`}
          className="flex items-center justify-between p-4 bg-white rounded-xl border border-border hover:shadow-md transition-all group"
        >
          <span className="text-sm font-medium text-foreground">ISGOTT Checklist</span>
          <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />
        </Link>
        <Link
          href={`/transfers/${transferId}/certificate`}
          className="flex items-center justify-between p-4 bg-white rounded-xl border border-border hover:shadow-md transition-all group"
        >
          <span className="text-sm font-medium text-foreground">Quantity Certificate</span>
          <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />
        </Link>
      </div>

      <style jsx>{`
        @keyframes slide {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(200%); }
        }
        .animate-slide {
          animation: slide 2s linear infinite;
        }
      `}</style>
    </div>
  );
}
