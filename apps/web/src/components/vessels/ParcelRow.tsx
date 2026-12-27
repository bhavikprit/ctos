import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRightLeft, Cylinder, Package } from "lucide-react";
import { FormError, PARCEL_STATUS, StatusBadge } from "@/components/common";
import { TransferStatusBadge } from "@/components/transfers/TransferStatusBadge";
import { Button } from "@/components/ui";
import { useHasRole, useSave, useTanks } from "@/hooks";
import { api } from "@/lib/api";
import { CAN_PLAN, formatNumber } from "@/lib/transferRules";
import type { VesselCallDetail } from "@/lib/types";

type Parcel = VesselCallDetail["parcels"][number];

/** One parcel of a ship, with its tank, its transfers and what to do next. */
export function ParcelRow({ parcel }: { parcel: Parcel }) {
  const canPlan = useHasRole(CAN_PLAN);
  const tanks = useTanks();
  const [isChoosingTank, setIsChoosingTank] = useState(false);
  const tank = tanks.data?.find((entry) => entry.id === parcel.allocatedTankId);
  const hasTransfer = parcel.transferRecords.some((transfer) => transfer.status !== "TERMINATED");
  const isWaiting = ["NOMINATED", "ALLOCATED"].includes(parcel.status) && !hasTransfer;

  return (
    <li className="p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-amber-50 flex items-center justify-center flex-shrink-0">
            <Package className="w-5 h-5 text-amber-500" />
          </div>
          <div className="min-w-0">
            <p className="font-medium text-sm text-foreground">{parcel.product.name}</p>
            <p className="text-xs text-muted-foreground">
              {[`${formatNumber(parcel.nominatedVolume)} m³`, parcel.owner, parcel.qualitySpec].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {tank && (
            <Link href={`/tanks/${tank.id}`} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:underline">
              <Cylinder className="w-3.5 h-3.5" />
              Tank {tank.code}
            </Link>
          )}
          <StatusBadge status={parcel.status} styles={PARCEL_STATUS} />
          {canPlan && isWaiting && parcel.status === "NOMINATED" && !isChoosingTank && (
            <Button size="sm" variant="outline" onClick={() => setIsChoosingTank(true)}>
              <Cylinder className="w-4 h-4 mr-2" />
              Allocate Tank
            </Button>
          )}
          {canPlan && isWaiting && (
            <Button size="sm" asChild>
              <Link href={`/transfers/new?parcel=${parcel.id}`}>
                <ArrowRightLeft className="w-4 h-4 mr-2" />
                Set Up Transfer
              </Link>
            </Button>
          )}
        </div>
      </div>

      {parcel.transferRecords.map((transfer) => (
        <div key={transfer.id} className="sm:ml-14 flex flex-wrap items-center gap-3 text-sm">
          <Link href={`/transfers/${transfer.id}`} className="font-medium text-primary hover:underline">
            {transfer.transferNumber}
          </Link>
          <TransferStatusBadge status={transfer.status} />
        </div>
      ))}

      {isChoosingTank && <TankChoice parcel={parcel} onDone={() => setIsChoosingTank(false)} />}
    </li>
  );
}

/** Tanks approved for the product, best fit first. */
function TankChoice({ parcel, onDone }: { parcel: Parcel; onDone: () => void }) {
  const query = { productId: parcel.productId, volume: parcel.nominatedVolume };
  const tanks = useQuery({ queryKey: ["tanks", "recommend", query], queryFn: () => api.recommendTanks(query) });
  const allocate = useSave((tankId: string) => api.allocateTank(parcel.id, tankId), onDone);

  return (
    <div className="sm:ml-14 p-4 bg-muted/20 rounded-lg border border-border space-y-3">
      <p className="text-sm font-medium text-foreground">Available tanks approved for {parcel.product.name}</p>
      {tanks.isPending && <p className="text-sm text-muted-foreground">Loading...</p>}
      {tanks.data?.length === 0 && (
        <p className="text-sm text-muted-foreground">No available tank is approved for this product.</p>
      )}
      <ul className="space-y-2">
        {tanks.data?.map((tank) => (
          <li key={tank.id} className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-foreground">{tank.code}</p>
              <p className="text-xs text-muted-foreground">{tank.reason}</p>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => allocate.mutate(tank.id)}
              disabled={!tank.hasCapacity || allocate.isPending}
            >
              Allocate {tank.code}
            </Button>
          </li>
        ))}
      </ul>
      <FormError error={allocate.error ?? tanks.error} />
      <Button size="sm" variant="ghost" onClick={onDone}>
        Cancel
      </Button>
    </div>
  );
}
