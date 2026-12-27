import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { TANK_STATUS } from "@/components/common";
import { LEVEL_COLORS, tankLevel } from "@/lib/tankLevel";
import { formatNumber } from "@/lib/transferRules";
import type { TankSummary } from "@/lib/types";
import { cn } from "@/lib/utils";

/** A small picture of one tank and how full it is. */
export function TankTile({ tank }: { tank: TankSummary }) {
  const { fillPct, alarm } = tankLevel(tank);
  return (
    <Link
      href={`/tanks/${tank.id}`}
      aria-label={`Tank ${tank.code}, ${fillPct}% full, ${TANK_STATUS[tank.status].label.toLowerCase()}`}
      className="block rounded-lg border border-border p-2 text-center hover:shadow-md transition-shadow"
    >
      <p className="flex items-center justify-center gap-1 text-xs font-semibold text-foreground">
        {tank.code}
        {alarm && <AlertTriangle className={cn("w-3 h-3", alarm === "HHLA" ? "text-red-500" : "text-amber-500")} />}
      </p>
      <div className="relative h-12 my-1.5 bg-muted/40 rounded-md overflow-hidden">
        <div
          className={cn("absolute bottom-0 inset-x-0 opacity-50", LEVEL_COLORS[alarm ?? "none"])}
          style={{ height: `${fillPct}%` }}
        />
        <span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-slate-700">{fillPct}%</span>
      </div>
      <p className="text-[11px] text-muted-foreground whitespace-nowrap">{formatNumber(tank.currentLevelM3, 0)} m³</p>
    </Link>
  );
}
