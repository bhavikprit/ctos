import { factsFrom, formatNumber, shoreFigure, type TransferFacts } from "@/lib/transferRules";
import type { TransferDetail, TransferSummary } from "@/lib/types";

export const TRANSFER_TYPES: Record<string, string> = {
  SHIP_TO_TANK: "Ship → Tank",
  TANK_TO_SHIP: "Tank → Ship",
  TANK_TO_TANK: "Tank → Tank",
  TANK_TO_TRUCK: "Tank → Truck",
  TANK_TO_IBC: "Tank → IBC",
  CROSS_TERMINAL: "Cross-Terminal",
  IBC_TO_TRUCK: "IBC → Truck",
};

/** Where the product comes from or goes to, in words. A ship is stored by the id of its visit. */
export function endLabel(transfer: TransferSummary | TransferDetail, end: "source" | "dest"): string {
  const [type, id] =
    end === "source" ? [transfer.sourceType, transfer.sourceId] : [transfer.destType, transfer.destId];
  if (type === "vessel") return transfer.parcel?.vesselCall.vesselName ?? "Ship";
  return type === "tank" ? `Tank ${id}` : id;
}

export function progressPct(transfer: Pick<TransferSummary, "actualVolume" | "plannedVolume">): number {
  if (!transfer.plannedVolume) return 0;
  return Math.min(100, Math.round(((transfer.actualVolume ?? 0) / transfer.plannedVolume) * 100));
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function withUnit(value: number | null, unit: string): string {
  return value === null ? "—" : `${formatNumber(value)}${unit}`;
}

/** What each side measured, named for the direction the product moves in. */
export function measured(transfer: TransferDetail) {
  const facts: TransferFacts = factsFrom(transfer);
  const loading = transfer.destType === "vessel";
  return {
    facts,
    shoreLabel: loading ? "Shore delivered" : "Shore received",
    shipLabel: loading ? "Ship received" : "Ship discharged",
    shore: shoreFigure(facts),
  };
}
