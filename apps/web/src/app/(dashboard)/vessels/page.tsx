"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Anchor, ChevronRight, Plus, Ship } from "lucide-react";
import { DataTable, LoadState, StatusBadge, StatusCounts, VESSEL_STATUS } from "@/components/common";
import { Button } from "@/components/ui";
import { useHasRole, useVesselCalls } from "@/hooks";
import { formatDateTime } from "@/lib/transferDisplay";
import { CAN_PLAN } from "@/lib/transferRules";
import type { VesselCallSummary } from "@/lib/types";

const COLUMNS = [
  {
    key: "vessel",
    header: "Vessel",
    cell: (row: VesselCallSummary) => (
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-blue-50 hidden sm:flex items-center justify-center flex-shrink-0">
          <Ship className="w-4 h-4 text-blue-500" />
        </div>
        <div>
          {/* A real link, so the row can also be opened with the keyboard. */}
          <Link
            href={`/vessels/${row.id}`}
            onClick={(event) => event.stopPropagation()}
            className="font-semibold text-foreground hover:underline"
          >
            {row.vesselName}
          </Link>
          <p className="text-xs text-muted-foreground">IMO {row.imoNumber ?? "—"}</p>
        </div>
      </div>
    ),
  },
  {
    key: "status",
    header: "Status",
    cell: (row: VesselCallSummary) => <StatusBadge status={row.status} styles={VESSEL_STATUS} />,
  },
  {
    key: "berth",
    header: "Berth",
    cell: (row: VesselCallSummary) => (
      <div className="flex items-center gap-1.5">
        <Anchor className="w-3 h-3 text-muted-foreground" />
        <span className="text-sm">{row.berth?.code ?? "—"}</span>
      </div>
    ),
  },
  {
    key: "eta",
    header: "ETA",
    cell: (row: VesselCallSummary) => <span className="text-sm">{formatDateTime(row.eta)}</span>,
    className: "hidden md:table-cell",
  },
  {
    key: "agent",
    header: "Agent",
    cell: (row: VesselCallSummary) => <span className="text-sm text-muted-foreground">{row.agent ?? "—"}</span>,
    className: "hidden lg:table-cell",
  },
  {
    key: "parcels",
    header: "Parcels",
    cell: (row: VesselCallSummary) => (
      <span className="text-sm">{row.parcels.map((parcel) => parcel.product.name).join(", ") || "—"}</span>
    ),
    className: "hidden md:table-cell",
  },
  {
    key: "actions",
    header: "",
    cell: () => <ChevronRight className="w-4 h-4 text-muted-foreground" />,
    className: "w-10 hidden sm:table-cell",
  },
];

export default function VesselsPage() {
  const router = useRouter();
  const canPlan = useHasRole(CAN_PLAN);
  const query = useVesselCalls();
  if (!query.data) return <LoadState what="Vessel calls" query={query} />;
  const calls = query.data.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Vessel Calls</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {calls.length} vessel call{calls.length === 1 ? "" : "s"}
          </p>
        </div>
        {canPlan && (
          <Button asChild>
            <Link href="/vessels/new">
              <Plus className="w-4 h-4 mr-2" />
              New Vessel Call
            </Link>
          </Button>
        )}
      </div>

      <StatusCounts records={calls} styles={VESSEL_STATUS} />

      <DataTable
        data={calls}
        columns={COLUMNS}
        searchPlaceholder="Search vessels..."
        searchKey={(row) => `${row.vesselName} ${row.imoNumber ?? ""} ${row.agent ?? ""}`}
        onRowClick={(row) => router.push(`/vessels/${row.id}`)}
        emptyMessage="No vessel calls yet. Create one to get started."
      />
    </div>
  );
}
