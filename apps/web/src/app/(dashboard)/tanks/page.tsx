"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { LoadState, StatusBadge, StatusCounts, TANK_STATUS } from "@/components/common";
import { useTanks } from "@/hooks";
import { LEVEL_COLORS, tankLevel } from "@/lib/tankLevel";
import { formatNumber } from "@/lib/transferRules";

export default function TanksPage() {
  const query = useTanks();
  if (!query.data) return <LoadState what="Tanks" query={query} />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">Tank Farm</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Overview of all storage tanks, fill levels, and operational status
        </p>
      </div>

      <StatusCounts records={query.data} styles={TANK_STATUS} />

      {/* Tank grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {query.data.map((tank) => {
          const { fillPct, hlaPct, hhlaPct, alarm } = tankLevel(tank);
          return (
            <Link
              key={tank.id}
              href={`/tanks/${tank.id}`}
              className="bg-white rounded-xl border border-border p-5 hover:shadow-md transition-shadow block"
            >
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="font-bold text-foreground">{tank.code}</h3>
                  <p className="text-xs text-muted-foreground">{tank.name}</p>
                </div>
                <StatusBadge status={tank.status} styles={TANK_STATUS} />
              </div>

              {/* Fill level visual */}
              <div className="mb-3">
                <div className="flex items-end justify-between mb-1">
                  <span className="text-2xl font-bold text-foreground">{fillPct}%</span>
                  <span className="text-xs text-muted-foreground">
                    {formatNumber(tank.currentLevelM3)} / {formatNumber(tank.capacityM3)} m³
                  </span>
                </div>
                <div className="relative h-3 bg-muted rounded-full overflow-hidden">
                  {/* HLA marker */}
                  <div
                    className="absolute top-0 bottom-0 w-px bg-amber-400 z-10"
                    style={{ left: `${hlaPct}%` }}
                  />
                  {/* HHLA marker */}
                  <div
                    className="absolute top-0 bottom-0 w-px bg-red-400 z-10"
                    style={{ left: `${hhlaPct}%` }}
                  />
                  {/* Fill bar */}
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${LEVEL_COLORS[alarm ?? "none"]}`}
                    style={{ width: `${fillPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between mt-1">
                  <span className="text-[10px] text-muted-foreground">0%</span>
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] text-amber-700">HLA {hlaPct}%</span>
                    <span className="text-[10px] text-red-600">HHLA {hhlaPct}%</span>
                  </div>
                </div>
              </div>

              {/* Warning badges */}
              {alarm === "HHLA" && (
                <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-red-50 text-red-600 text-xs mb-2">
                  <AlertTriangle className="w-3 h-3" />
                  High-High Level Alarm
                </div>
              )}
              {alarm === "HLA" && (
                <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-amber-50 text-amber-600 text-xs mb-2">
                  <AlertTriangle className="w-3 h-3" />
                  High Level Alarm
                </div>
              )}

              {/* Product compatibility */}
              <div className="mt-2">
                <p className="text-xs text-muted-foreground mb-1">Compatible products:</p>
                <div className="flex flex-wrap gap-1">
                  {tank.compatibleProducts.map(({ product }) => (
                    <span key={product.id} className="px-1.5 py-0.5 rounded bg-muted text-xs text-foreground">
                      {product.name}
                    </span>
                  ))}
                </div>
              </div>

              {/* Available capacity */}
              <div className="mt-3 pt-3 border-t border-border">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Available</span>
                  <span className="font-medium text-foreground">
                    {formatNumber(tank.availableCapacity)} m³
                  </span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
