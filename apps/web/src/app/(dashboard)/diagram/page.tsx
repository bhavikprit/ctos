"use client";

import Link from "next/link";
import { Anchor, ArrowRight, Ship } from "lucide-react";
import { LoadState } from "@/components/common";
import { TankTile } from "@/components/tanks/TankTile";
import { TransferStatusBadge } from "@/components/transfers/TransferStatusBadge";
import { useBerths, useTanks, useTransfers } from "@/hooks";
import { endLabel } from "@/lib/transferDisplay";
import { formatNumber } from "@/lib/transferRules";
import { cn } from "@/lib/utils";

export default function DiagramPage() {
  const berths = useBerths();
  const transfers = useTransfers();
  const tanks = useTanks();
  if (!berths.data) return <LoadState what="Berths" query={berths} />;
  if (!transfers.data) return <LoadState what="Transfers" query={transfers} />;
  if (!tanks.data) return <LoadState what="Tanks" query={tanks} />;
  const connected = transfers.data.data.filter((transfer) => ["IN_PROGRESS", "PAUSED"].includes(transfer.status));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Terminal Diagram</h1>
        <p className="text-sm text-muted-foreground mt-0.5">Berths, tanks and the transfers that connect them right now</p>
      </div>

      <div className="bg-white rounded-xl border border-border p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-[180px_260px_1fr] gap-8">
        <section>
          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Berths</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-4">
            {berths.data.map((berth) => (
              <div
                key={berth.id}
                className={cn(
                  "rounded-xl border-2 p-4",
                  berth.currentVessel ? "border-purple-400 bg-purple-50" : "border-slate-200 bg-white"
                )}
              >
                <p className="flex items-center gap-2 text-xs font-bold text-foreground">
                  <Anchor className={cn("w-4 h-4", berth.currentVessel ? "text-purple-500" : "text-slate-400")} />
                  {berth.code}
                </p>
                <p className="text-xs text-muted-foreground mt-1">{berth.name}</p>
                {berth.currentVessel && (
                  <Link
                    href={`/vessels/${berth.currentVessel.id}`}
                    className="mt-2 pt-2 border-t border-purple-200 flex items-center gap-1 text-xs font-medium text-purple-700 hover:underline"
                  >
                    <Ship className="w-3 h-3 flex-shrink-0" />
                    {berth.currentVessel.vesselName}
                  </Link>
                )}
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Transfers</h2>
          {connected.length === 0 && <p className="text-sm text-muted-foreground">Nothing is being pumped right now.</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
            {connected.map((transfer) => (
              <Link
                key={transfer.id}
                href={`/transfers/${transfer.id}`}
                className={cn(
                  "block rounded-xl border-2 p-4 hover:shadow-md transition-shadow",
                  transfer.status === "IN_PROGRESS" ? "border-blue-400 bg-blue-50" : "border-amber-300 bg-amber-50"
                )}
              >
                <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-foreground">
                  {endLabel(transfer, "source")}
                  <ArrowRight
                    className={cn("w-4 h-4", transfer.status === "IN_PROGRESS" ? "text-blue-500 animate-pulse" : "text-amber-500")}
                  />
                  {endLabel(transfer, "dest")}
                </p>
                <p className="text-xs text-muted-foreground mt-1 mb-2">
                  {[transfer.parcel?.product.name, transfer.flowRateM3h && `${formatNumber(transfer.flowRateM3h)} m³/h`]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <TransferStatusBadge status={transfer.status} />
              </Link>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Tank Farm</h2>
          <div className="grid grid-cols-3 sm:grid-cols-4 2xl:grid-cols-6 gap-3">
            {tanks.data.map((tank) => (
              <TankTile key={tank.id} tank={tank} />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
