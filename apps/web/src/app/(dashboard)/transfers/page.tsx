"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Activity, ChevronRight, Plus, Ship } from "lucide-react";
import { DataTable, LoadState } from "@/components/common";
import { TRANSFER_STATUS, TransferStatusBadge } from "@/components/transfers/TransferStatusBadge";
import { Button } from "@/components/ui";
import { useHasRole, useTransfers } from "@/hooks";
import { TRANSFER_TYPES, progressPct } from "@/lib/transferDisplay";
import { CAN_PLAN, formatNumber, isLocked, type TransferStatus } from "@/lib/transferRules";
import type { TransferSummary } from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUSES = Object.keys(TRANSFER_STATUS) as TransferStatus[];

export default function TransfersPage() {
  const router = useRouter();
  const canPlan = useHasRole(CAN_PLAN);
  const query = useTransfers();
  const [statusFilter, setStatusFilter] = useState<TransferStatus | "all">("all");
  if (!query.data) return <LoadState what="Transfers" query={query} />;

  const transfers = query.data.data;
  const filtered = statusFilter === "all" ? transfers : transfers.filter((t) => t.status === statusFilter);
  const activeCount = transfers.filter((t) => !isLocked(t.status)).length;

  const columns = [
    {
      key: "transfer",
      header: "Transfer",
      cell: (row: TransferSummary) => {
        const { icon: StatusIcon, className } = TRANSFER_STATUS[row.status];
        return (
          <div className="flex items-center gap-3">
            <div className={cn("w-9 h-9 rounded-lg hidden sm:flex items-center justify-center flex-shrink-0", className)}>
              <StatusIcon className="w-4 h-4" />
            </div>
            <div className="whitespace-nowrap">
              {/* A real link, so the row can also be opened with the keyboard. */}
              <Link
                href={`/transfers/${row.id}`}
                onClick={(event) => event.stopPropagation()}
                className="font-semibold text-foreground hover:underline"
              >
                {row.transferNumber}
              </Link>
              <p className="text-xs text-muted-foreground">{TRANSFER_TYPES[row.type]}</p>
            </div>
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      cell: (row: TransferSummary) => <TransferStatusBadge status={row.status} />,
    },
    {
      key: "product",
      header: "Product",
      cell: (row: TransferSummary) => <span className="text-sm">{row.parcel?.product.name ?? "—"}</span>,
      className: "hidden md:table-cell",
    },
    {
      key: "vessel",
      header: "Vessel",
      cell: (row: TransferSummary) => (
        <div className="flex items-center gap-1.5">
          {row.parcel && <Ship className="w-3 h-3 text-muted-foreground" />}
          <span className="text-sm">{row.parcel?.vesselCall.vesselName ?? "—"}</span>
        </div>
      ),
      className: "hidden md:table-cell",
    },
    {
      key: "volume",
      header: "Volume",
      cell: (row: TransferSummary) => {
        const progress = progressPct(row);
        return (
          <div className="min-w-[100px]">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs text-muted-foreground">
                {formatNumber(row.actualVolume ?? 0)} / {formatNumber(row.plannedVolume)} m³
              </span>
            </div>
            <div className="h-1.5 bg-muted rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  row.status === "COMPLETED" ? "bg-green-500" :
                  row.status === "IN_PROGRESS" ? "bg-blue-500" :
                  row.status === "PAUSED" ? "bg-amber-500" :
                  "bg-slate-300"
                }`}
                style={{ width: `${Math.min(progress, 100)}%` }}
              />
            </div>
          </div>
        );
      },
      className: "hidden sm:table-cell",
    },
    {
      key: "flowRate",
      header: "Flow Rate",
      cell: (row: TransferSummary) => (
        <div className="flex items-center gap-1.5">
          {row.flowRateM3h ? <Activity className="w-3 h-3 text-blue-500 animate-pulse" /> : null}
          <span className="text-sm font-mono whitespace-nowrap">
            {row.flowRateM3h ? `${formatNumber(row.flowRateM3h)} m³/h` : "—"}
          </span>
        </div>
      ),
      className: "hidden lg:table-cell",
    },
    {
      key: "actions",
      header: "",
      cell: () => <ChevronRight className="w-4 h-4 text-muted-foreground" />,
      className: "w-10 hidden sm:table-cell",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Transfers</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {transfers.length} total · {activeCount} active
          </p>
        </div>
        {canPlan && (
          <Button asChild>
            <Link href="/transfers/new">
              <Plus className="w-4 h-4 mr-2" />
              New Transfer
            </Link>
          </Button>
        )}
      </div>

      {/* Status filter tabs */}
      <div className="flex items-center gap-2 flex-wrap">
        <button
          onClick={() => setStatusFilter("all")}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
            statusFilter === "all"
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground hover:text-foreground"
          }`}
        >
          All ({transfers.length})
        </button>
        {STATUSES.map((status) => {
          const count = transfers.filter((t) => t.status === status).length;
          if (count === 0) return null;
          const { label, className } = TRANSFER_STATUS[status];
          return (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-medium transition-colors",
                statusFilter === status ? className : "bg-muted text-muted-foreground hover:text-foreground"
              )}
            >
              {label} ({count})
            </button>
          );
        })}
      </div>

      {/* Table */}
      <DataTable
        data={filtered}
        columns={columns}
        searchPlaceholder="Search transfers..."
        searchKey={(row) => `${row.transferNumber} ${row.parcel?.product?.name || ""} ${row.parcel?.vesselCall?.vesselName || ""}`}
        onRowClick={(row) => router.push(`/transfers/${row.id}`)}
        pageSize={25}
        emptyMessage="No transfers found"
      />
    </div>
  );
}
