"use client";

import { useState } from "react";
import { AlertOctagon } from "lucide-react";
import { FormError } from "@/components/common";
import { Button } from "@/components/ui";
import { useHasRole, useSave } from "@/hooks";
import { api } from "@/lib/api";
import { CAN_OPERATE } from "@/lib/transferRules";
import type { TransferDetail } from "@/lib/types";

const STOP_REASONS = ["Leak detected", "Equipment fault", "Safety concern", "Vessel request", "Other"];

/** Two presses stop the transfer: the button, then the reason, which has to be on record. */
export function EmergencyStop({ transfer }: { transfer: TransferDetail }) {
  const [isAsking, setIsAsking] = useState(false);
  const canStop = useHasRole(CAN_OPERATE);
  const stop = useSave(
    (reason: string) => api.emergencyStop(transfer.id, reason),
    () => setIsAsking(false)
  );
  if (transfer.status !== "IN_PROGRESS" || !canStop) return null;

  if (!isAsking) {
    return (
      <button
        onClick={() => setIsAsking(true)}
        className="flex items-center gap-2 px-6 py-3 bg-red-600 text-white rounded-xl font-bold text-sm hover:bg-red-700 transition-colors shadow-lg shadow-red-500/25"
      >
        <AlertOctagon className="w-5 h-5" />
        EMERGENCY STOP
      </button>
    );
  }
  return (
    <div role="alertdialog" aria-label="Emergency stop" className="w-full bg-red-50 border border-red-300 rounded-xl p-4 space-y-3">
      <p className="text-sm font-semibold text-red-900">Choose the reason to stop pumping now.</p>
      <div className="flex flex-wrap gap-2">
        {STOP_REASONS.map((reason, index) => (
          <Button
            key={reason}
            variant="destructive"
            autoFocus={index === 0}
            disabled={stop.isPending}
            onClick={() => stop.mutate(reason)}
          >
            {reason}
          </Button>
        ))}
        <Button variant="ghost" onClick={() => setIsAsking(false)}>
          Cancel
        </Button>
      </div>
      <FormError error={stop.error} />
    </div>
  );
}
