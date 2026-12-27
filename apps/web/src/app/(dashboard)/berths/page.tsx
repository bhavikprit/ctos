"use client";

import Link from "next/link";
import { Anchor, CheckCircle2, Ship } from "lucide-react";
import { LoadState, StatusBadge, VESSEL_STATUS } from "@/components/common";
import { Badge } from "@/components/ui";
import { useBerths } from "@/hooks";
import { withUnit } from "@/lib/transferDisplay";

export default function BerthsPage() {
  const query = useBerths();
  if (!query.data) return <LoadState what="Berths" query={query} />;
  const berths = query.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Berths</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          {berths.length} berths · {berths.filter((berth) => !berth.isOccupied).length} available
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {berths.map((berth) => (
          <section key={berth.id} className="bg-white rounded-xl border border-border overflow-hidden">
            <div className="p-5 border-b border-border flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center flex-shrink-0">
                  <Anchor className="w-6 h-6 text-blue-500" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-foreground">{berth.code}</h2>
                  <p className="text-xs text-muted-foreground">{berth.name}</p>
                </div>
              </div>
              <Badge variant={berth.isOccupied ? "active" : "success"}>{berth.isOccupied ? "Occupied" : "Available"}</Badge>
            </div>
            <div className="p-5 space-y-4">
              {berth.currentVessel ? (
                <Link
                  href={`/vessels/${berth.currentVessel.id}`}
                  className="flex items-center gap-3 p-3 bg-blue-50/50 rounded-lg border border-blue-200/50 hover:bg-blue-50"
                >
                  <Ship className="w-5 h-5 text-blue-500 flex-shrink-0" />
                  <span className="flex-1 text-sm font-semibold text-blue-800">{berth.currentVessel.vesselName}</span>
                  <StatusBadge status={berth.currentVessel.status} styles={VESSEL_STATUS} />
                </Link>
              ) : (
                <p className="flex items-center gap-3 p-3 bg-emerald-50/50 rounded-lg border border-emerald-200/50 text-sm font-semibold text-emerald-800">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 flex-shrink-0" />
                  Available for berthing
                </p>
              )}
              <dl className="grid grid-cols-2 gap-3 text-center">
                <div className="p-2 bg-muted/30 rounded-lg">
                  <dt className="text-xs text-muted-foreground">Max length</dt>
                  <dd className="text-sm font-bold text-foreground">{withUnit(berth.maxLOA, " m")}</dd>
                </div>
                <div className="p-2 bg-muted/30 rounded-lg">
                  <dt className="text-xs text-muted-foreground">Max draft</dt>
                  <dd className="text-sm font-bold text-foreground">{withUnit(berth.maxDraft, " m")}</dd>
                </div>
              </dl>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
