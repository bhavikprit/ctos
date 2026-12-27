import type { Tank } from "@/lib/types";

export type LevelAlarm = "HLA" | "HHLA" | null;

/** How full a tank is, and which of its two level alarms it has reached. */
export function tankLevel(tank: Pick<Tank, "capacityM3" | "currentLevelM3" | "hlaM3" | "hhlaM3">) {
  const percentage = (volume: number) => Math.round((volume / tank.capacityM3) * 100);
  let alarm: LevelAlarm = null;
  if (tank.currentLevelM3 >= tank.hhlaM3) alarm = "HHLA";
  else if (tank.currentLevelM3 >= tank.hlaM3) alarm = "HLA";
  return {
    fillPct: percentage(tank.currentLevelM3),
    hlaPct: percentage(tank.hlaM3),
    hhlaPct: percentage(tank.hhlaM3),
    alarm,
  };
}

export const LEVEL_COLORS: Record<NonNullable<LevelAlarm> | "none", string> = {
  HHLA: "bg-red-500",
  HLA: "bg-amber-500",
  none: "bg-blue-500",
};
