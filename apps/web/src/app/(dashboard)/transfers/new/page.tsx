"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRightLeft } from "lucide-react";
import { FormError, LoadState, SubPageHeader } from "@/components/common";
import { Button, Field, Input, Select } from "@/components/ui";
import { useHasRole, useSave, useTanks, useVesselCalls } from "@/hooks";
import { api } from "@/lib/api";
import { TRANSFER_TYPES } from "@/lib/transferDisplay";
import { CAN_PLAN, formatNumber, involvesShip, tankProblem } from "@/lib/transferRules";
import type { Product, TankSummary } from "@/lib/types";

const TYPES = ["SHIP_TO_TANK", "TANK_TO_SHIP", "TANK_TO_TANK", "TANK_TO_TRUCK", "TANK_TO_IBC", "CROSS_TERMINAL"];

/** Where the product goes when it leaves in something other than a tank or a ship. */
const OTHER_ENDS: Record<string, { type: string; label: string; example: string }> = {
  TANK_TO_TRUCK: { type: "truck", label: "Truck", example: "Truck bay 1" },
  TANK_TO_IBC: { type: "ibc", label: "IBC", example: "IBC filling point 2" },
  CROSS_TERMINAL: { type: "terminal", label: "Other terminal", example: "Name of the terminal" },
};

export default function NewTransferPage() {
  const router = useRouter();
  const canPlan = useHasRole(CAN_PLAN);
  const searchParams = useSearchParams();
  const vesselCalls = useVesselCalls();
  const tanks = useTanks();

  const [type, setType] = useState("SHIP_TO_TANK");
  const [parcelId, setParcelId] = useState(searchParams.get("parcel") ?? "");
  const [volume, setVolume] = useState<string | null>(null);
  const [fromTank, setFromTank] = useState<string | null>(null);
  const [toTank, setToTank] = useState<string | null>(null);
  const [otherEnd, setOtherEnd] = useState("");

  const calls = (vesselCalls.data?.data ?? []).filter((call) => call.status !== "DEPARTED");
  const withShip = involvesShip(type);
  const call = withShip ? calls.find((entry) => entry.parcels.some((parcel) => parcel.id === parcelId)) : undefined;
  const parcel = call?.parcels.find((entry) => entry.id === parcelId);
  const allocatedTank = tanks.data?.find((tank) => tank.id === parcel?.allocatedTankId)?.code ?? "";

  // The parcel fills in what it can. Anything typed or chosen by hand wins.
  const plannedVolume = volume ?? (parcel ? String(parcel.nominatedVolume) : "");
  const sourceTank = fromTank ?? (type === "TANK_TO_SHIP" ? allocatedTank : "");
  const destTank = toTank ?? (type === "SHIP_TO_TANK" ? allocatedTank : "");
  const other = OTHER_ENDS[type];

  const create = useSave(
    () =>
      api.createTransfer({
        parcelId: parcel?.id ?? null,
        type,
        plannedVolume: Number(plannedVolume),
        ...(type === "SHIP_TO_TANK"
          ? { sourceType: "vessel", sourceId: call!.id }
          : { sourceType: "tank", sourceId: sourceTank }),
        ...(type === "TANK_TO_SHIP"
          ? { destType: "vessel", destId: call!.id }
          : other
            ? { destType: other.type, destId: otherEnd }
            : { destType: "tank", destId: destTank }),
      }),
    (transfer) => router.push(`/transfers/${transfer.id}`)
  );

  if (!vesselCalls.data) return <LoadState what="Vessel calls" query={vesselCalls} />;
  if (!tanks.data) return <LoadState what="Tanks" query={tanks} />;

  const tankOptions = (role: "receiving" | "delivering") => (
    <TankOptions tanks={tanks.data} role={role} volume={Number(plannedVolume)} product={parcel?.product} />
  );

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <SubPageHeader
        title="New Transfer"
        description="Set up a new transfer operation"
        backHref="/transfers"
        backLabel="Back to transfers"
      />
      {!canPlan ? (
        <p className="bg-white rounded-xl border border-border p-6 text-sm text-muted-foreground">
          Transfers are planned by an admin, a terminal manager or a planner.
        </p>
      ) : (
        <form
          className="bg-white rounded-xl border border-border p-4 sm:p-6 space-y-5"
          onSubmit={(event) => {
            event.preventDefault();
            create.mutate(undefined);
          }}
        >
          <Field label="Transfer type">
            <Select value={type} onChange={(event) => setType(event.target.value)}>
              {TYPES.map((value) => (
                <option key={value} value={value}>
                  {TRANSFER_TYPES[value]}
                </option>
              ))}
            </Select>
          </Field>

          {withShip && (
            <Field
              label="Parcel"
              hint={parcel && call ? `${call.vesselName} · ${formatNumber(parcel.nominatedVolume)} m³ nominated` : undefined}
            >
              <Select
                value={parcel ? parcelId : ""}
                onChange={(event) => {
                  setParcelId(event.target.value);
                  setVolume(null);
                  setFromTank(null);
                  setToTank(null);
                }}
                required
              >
                <option value="" disabled>
                  Choose the ship&apos;s parcel
                </option>
                {calls
                  .filter((entry) => entry.parcels.length > 0)
                  .map((entry) => (
                    <optgroup key={entry.id} label={entry.vesselName}>
                      {entry.parcels.map(({ id, product, nominatedVolume, status }) => (
                        <option key={id} value={id} disabled={status === "COMPLETED"}>
                          {product.name}, {formatNumber(nominatedVolume)} m³ ({status.toLowerCase()})
                        </option>
                      ))}
                    </optgroup>
                  ))}
              </Select>
            </Field>
          )}

          <Field label="Planned volume (m³)">
            <Input
              type="number"
              step="any"
              min="0"
              value={plannedVolume}
              onChange={(event) => setVolume(event.target.value)}
              required
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {type !== "SHIP_TO_TANK" && (
              <Field label="From tank">
                <Select value={sourceTank} onChange={(event) => setFromTank(event.target.value)} required>
                  {tankOptions("delivering")}
                </Select>
              </Field>
            )}
            {(type === "SHIP_TO_TANK" || type === "TANK_TO_TANK") && (
              <Field label="To tank">
                <Select value={destTank} onChange={(event) => setToTank(event.target.value)} required>
                  {tankOptions("receiving")}
                </Select>
              </Field>
            )}
            {other && (
              <Field label={other.label}>
                <Input
                  value={otherEnd}
                  onChange={(event) => setOtherEnd(event.target.value)}
                  placeholder={other.example}
                  required
                />
              </Field>
            )}
          </div>

          <FormError error={create.error} />
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={() => router.push("/transfers")}>
              Cancel
            </Button>
            <Button disabled={create.isPending}>
              <ArrowRightLeft className="w-4 h-4 mr-2" />
              {create.isPending ? "Creating..." : "Create Transfer"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

/** All tanks. Those that cannot take part say why and cannot be chosen. */
function TankOptions({
  tanks,
  role,
  volume,
  product,
}: {
  tanks: TankSummary[];
  role: "receiving" | "delivering";
  volume: number;
  product?: Product;
}) {
  return (
    <>
      <option value="" disabled>
        Choose a tank
      </option>
      {tanks.map((tank) => {
        const problem = tankProblem(tank, role, volume, product);
        const amount = role === "receiving" ? `room for ${formatNumber(tank.availableCapacity)}` : formatNumber(tank.currentLevelM3);
        return (
          <option key={tank.id} value={tank.code} disabled={problem !== null}>
            {problem ?? `${tank.code}, ${amount} m³`}
          </option>
        );
      })}
    </>
  );
}
