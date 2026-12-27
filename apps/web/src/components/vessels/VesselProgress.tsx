import { useState } from "react";
import { FormError } from "@/components/common";
import { Button, Select } from "@/components/ui";
import { useBerths, useSave } from "@/hooks";
import { api } from "@/lib/api";
import type { VesselCallDetail } from "@/lib/types";

/** Moves a ship on through its visit: arrived, berthed, departed. A transfer moves it to operations. */
export function VesselProgress({ call }: { call: VesselCallDetail }) {
  const berths = useBerths();
  const [chosenBerth, setChosenBerth] = useState("");
  const update = useSave((change: Record<string, string>) => api.updateVesselCall(call.id, change));
  const berthId = chosenBerth || call.berthId || "";
  const now = () => new Date().toISOString();
  const isWorking = call.parcels.some((parcel) => parcel.status === "TRANSFERRING");

  return (
    <div className="flex flex-wrap items-center gap-3">
      {call.status === "SCHEDULED" && (
        <Button onClick={() => update.mutate({ status: "ARRIVED", ata: now() })} disabled={update.isPending}>
          Mark Arrived
        </Button>
      )}
      {call.status === "ARRIVED" && (
        <>
          <Select
            aria-label="Berth"
            className="w-auto"
            value={berthId}
            onChange={(event) => setChosenBerth(event.target.value)}
          >
            <option value="" disabled>
              Choose a berth
            </option>
            {berths.data?.map((berth) => (
              <option
                key={berth.id}
                value={berth.id}
                disabled={berth.currentVessel !== null && berth.currentVessel.id !== call.id}
              >
                {berth.name}
                {berth.currentVessel && berth.currentVessel.id !== call.id && ` (${berth.currentVessel.vesselName})`}
              </option>
            ))}
          </Select>
          <Button
            onClick={() => update.mutate({ status: "BERTHED", berthId })}
            disabled={!berthId || update.isPending}
          >
            Mark Berthed
          </Button>
        </>
      )}
      {["BERTHED", "OPERATIONS", "COMPLETED"].includes(call.status) && !isWorking && (
        <Button
          variant="outline"
          onClick={() => update.mutate({ status: "DEPARTED", atd: now() })}
          disabled={update.isPending}
        >
          Mark Departed
        </Button>
      )}
      <FormError error={update.error} />
    </div>
  );
}
