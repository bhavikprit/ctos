"use client";

import { useState } from "react";
import { LoadState } from "@/components/common";
import { EventList } from "@/components/transfers/EventList";
import { useActivity } from "@/hooks";
import type { ActivityEvent } from "@/lib/types";
import { cn } from "@/lib/utils";

const LIMIT = 200;

const FILTERS: Record<string, string[] | null> = {
  All: null,
  Readings: ["FLOW_RATE_CHANGE", "ULLAGE_READING", "SHIP_FIGURE_RECORDED"],
  Safety: ["CHECKLIST_COMPLETED", "CHECKLIST_SIGNED", "EMERGENCY_STOP", "ALARM_TRIGGERED", "VARIANCE_ALERT"],
  Certificates: ["CERTIFICATE_GENERATED", "CERTIFICATE_SIGNED"],
  Messages: ["COMMUNICATION"],
};

export default function ActivityPage() {
  const query = useActivity(LIMIT);
  const [filter, setFilter] = useState("All");
  if (!query.data) return <LoadState what="Activity" query={query} />;

  const types = FILTERS[filter];
  const byDay = new Map<string, ActivityEvent[]>();
  for (const event of query.data) {
    if (types && !types.includes(event.eventType)) continue;
    const day = new Date(event.timestamp).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
    byDay.set(day, [...(byDay.get(day) ?? []), event]);
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Activity Log</h1>
        <p className="text-sm text-muted-foreground mt-0.5">Everything recorded against your transfers, newest first</p>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {Object.keys(FILTERS).map((name) => (
          <button
            key={name}
            aria-pressed={filter === name}
            onClick={() => setFilter(name)}
            className={cn(
              "px-3 py-1.5 rounded-lg text-xs font-medium transition-colors",
              filter === name ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"
            )}
          >
            {name}
          </button>
        ))}
      </div>

      {byDay.size === 0 && (
        <div className="bg-white rounded-xl border border-border">
          <EventList events={[]} />
        </div>
      )}
      {Array.from(byDay).map(([day, events]) => (
        <section key={day}>
          <h2 className="text-sm font-semibold text-foreground mb-2">{day}</h2>
          <div className="bg-white rounded-xl border border-border">
            <EventList events={events} />
          </div>
        </section>
      ))}
    </div>
  );
}
