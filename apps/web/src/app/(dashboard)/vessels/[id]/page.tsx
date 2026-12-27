"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { Anchor, Calendar, Package, Plus } from "lucide-react";
import { LoadState, StatusBadge, SubPageHeader, VESSEL_STATUS } from "@/components/common";
import { AddParcelForm } from "@/components/vessels/AddParcelForm";
import { ParcelRow } from "@/components/vessels/ParcelRow";
import { VesselProgress } from "@/components/vessels/VesselProgress";
import { Button } from "@/components/ui";
import { useHasRole, useVesselCall } from "@/hooks";
import { formatDateTime } from "@/lib/transferDisplay";
import { CAN_PLAN } from "@/lib/transferRules";

export default function VesselCallDetailPage() {
  const { id } = useParams<{ id: string }>();
  const query = useVesselCall(id);
  const canPlan = useHasRole(CAN_PLAN);
  const [isAdding, setIsAdding] = useState(false);
  if (!query.data) return <LoadState what="Vessel call" query={query} />;
  const call = query.data;

  const info = [
    { label: "Expected", value: formatDateTime(call.eta), icon: Calendar },
    { label: "Arrived", value: formatDateTime(call.ata), icon: Calendar },
    { label: "Departed", value: formatDateTime(call.atd), icon: Calendar },
    { label: "Berth", value: call.berth?.name ?? "Not assigned", icon: Anchor },
  ];

  return (
    <div className="space-y-6">
      <SubPageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {call.vesselName}
            <StatusBadge status={call.status} styles={VESSEL_STATUS} />
          </span>
        }
        description={[call.imoNumber && `IMO ${call.imoNumber}`, call.agent].filter(Boolean).join(" · ")}
        backHref="/vessels"
        backLabel="Back to vessel calls"
        actions={canPlan && <VesselProgress call={call} />}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {info.map(({ label, value, icon: Icon }) => (
          <div key={label} className="bg-white rounded-xl border border-border p-4">
            <p className="flex items-center gap-2 text-muted-foreground text-xs mb-1">
              <Icon className="w-3.5 h-3.5" />
              {label}
            </p>
            <p className="font-semibold text-foreground">{value}</p>
          </div>
        ))}
      </div>

      {call.notes && (
        <section className="bg-white rounded-xl border border-border p-5">
          <h2 className="text-sm font-semibold text-foreground mb-2">Notes</h2>
          <p className="text-sm text-muted-foreground">{call.notes}</p>
        </section>
      )}

      <section className="bg-white rounded-xl border border-border overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-border flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-foreground">Cargo Parcels</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Each parcel gets a tank and a transfer</p>
          </div>
          {canPlan && !isAdding && (
            <Button size="sm" onClick={() => setIsAdding(true)}>
              <Plus className="w-4 h-4 mr-2" />
              Add Parcel
            </Button>
          )}
        </div>
        {isAdding && <AddParcelForm vesselCallId={call.id} onDone={() => setIsAdding(false)} />}
        {call.parcels.length === 0 ? (
          <div className="p-12 text-center">
            <Package className="w-10 h-10 text-muted-foreground/20 mx-auto mb-3" />
            <p className="text-muted-foreground">No parcels yet</p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {call.parcels.map((parcel) => (
              <ParcelRow key={parcel.id} parcel={parcel} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
