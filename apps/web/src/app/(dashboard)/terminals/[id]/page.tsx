"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { Anchor, Building2, Cylinder, Edit3, Gauge, GitBranch } from "lucide-react";
import { LoadState, StatusBadge, SubPageHeader, TANK_STATUS } from "@/components/common";
import { AssetSection } from "@/components/terminals/AssetSection";
import { RecordForm, TERMINAL_FIELDS } from "@/components/terminals/RecordForm";
import { Badge, Button } from "@/components/ui";
import { useHasRole, useTerminal } from "@/hooks";
import { api } from "@/lib/api";
import { LEVEL_COLORS, tankLevel } from "@/lib/tankLevel";
import { withUnit } from "@/lib/transferDisplay";
import { CAN_MANAGE, formatNumber } from "@/lib/transferRules";
import type { TerminalDetail } from "@/lib/types";
import { cn } from "@/lib/utils";

const TABS = [
  { key: "overview", label: "Overview", icon: Building2 },
  { key: "tanks", label: "Tanks", icon: Cylinder },
  { key: "pipelines", label: "Pipelines", icon: GitBranch },
  { key: "berths", label: "Berths", icon: Anchor },
  { key: "pumps", label: "Pumps & Valves", icon: Gauge },
];

export default function TerminalDetailPage() {
  const { id } = useParams<{ id: string }>();
  const query = useTerminal(id);
  const [activeTab, setActiveTab] = useState("overview");
  if (!query.data) return <LoadState what="Terminal" query={query} />;
  const terminal = query.data;
  type Kind = Parameters<typeof api.addToTerminal>[1];
  const addTo = (kind: Kind) => (values: Record<string, unknown>) => api.addToTerminal(terminal.id, kind, values);

  return (
    <div className="space-y-6">
      <SubPageHeader
        title={terminal.name}
        description={[terminal.code, terminal.location].filter(Boolean).join(" · ")}
        backHref="/terminals"
        backLabel="Back to terminals"
      />

      <div className="border-b border-border overflow-x-auto">
        <div role="tablist" className="flex items-center gap-1 min-w-max">
          {TABS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              role="tab"
              aria-selected={activeTab === key}
              onClick={() => setActiveTab(key)}
              className={cn(
                "flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors",
                activeTab === key
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === "overview" && <Overview terminal={terminal} />}

      {activeTab === "tanks" && (
        <AssetSection
          name="Tank"
          records={terminal.tanks}
          columns={[
            { key: "status", header: "Status", cell: (tank) => <StatusBadge status={tank.status} styles={TANK_STATUS} /> },
            {
              key: "level",
              header: "Level",
              cell: (tank) => `${formatNumber(tank.currentLevelM3)} / ${formatNumber(tank.capacityM3)} m³`,
            },
            { key: "type", header: "Type", cell: (tank) => tank.tankType ?? "—", className: "hidden md:table-cell" },
            {
              key: "alarms",
              header: "HLA / HHLA",
              cell: (tank) => `${formatNumber(tank.hlaM3)} / ${formatNumber(tank.hhlaM3)} m³`,
              className: "hidden lg:table-cell",
            },
            {
              key: "heated",
              header: "Heated",
              cell: (tank) => (tank.heated ? "Yes" : "No"),
              className: "hidden lg:table-cell",
            },
          ]}
          fields={[
            { name: "capacityM3", label: "Capacity (m³)", isNumber: true },
            { name: "hlaM3", label: "High level alarm (m³)", isNumber: true },
            { name: "hhlaM3", label: "High-high level alarm (m³)", isNumber: true },
            { name: "tankType", label: "Type", options: ["Fixed roof", "Floating roof", "Horizontal", "Pressurized"] },
            { name: "heated", label: "Heated", options: ["No", "Yes"] },
          ]}
          add={(values) => addTo("tanks")({ ...values, heated: values.heated === "Yes" })}
        />
      )}

      {activeTab === "pipelines" && (
        <AssetSection
          name="Pipeline"
          records={terminal.pipelines}
          columns={[
            { key: "flow", header: "Max flow", cell: (pipeline) => `${formatNumber(pipeline.maxFlowRate)} m³/h` },
            { key: "diameter", header: "Diameter", cell: (pipeline) => `${formatNumber(pipeline.diameterMm)} mm` },
            { key: "length", header: "Length", cell: (pipeline) => `${formatNumber(pipeline.lengthM)} m` },
          ]}
          fields={[
            { name: "diameterMm", label: "Diameter (mm)", isNumber: true },
            { name: "lengthM", label: "Length (m)", isNumber: true },
            { name: "maxFlowRate", label: "Max flow (m³/h)", isNumber: true },
          ]}
          add={addTo("pipelines")}
        />
      )}

      {activeTab === "berths" && (
        <AssetSection
          name="Berth"
          records={terminal.berths}
          columns={[
            { key: "length", header: "Max length", cell: (berth) => withUnit(berth.maxLOA, " m") },
            { key: "draft", header: "Max draft", cell: (berth) => withUnit(berth.maxDraft, " m") },
          ]}
          fields={[
            { name: "maxLOA", label: "Max length (m)", isNumber: true },
            { name: "maxDraft", label: "Max draft (m)", isNumber: true },
          ]}
          add={addTo("berths")}
        />
      )}

      {activeTab === "pumps" && (
        <>
          <AssetSection
            name="Pump"
            records={terminal.pumps}
            columns={[
              {
                key: "status",
                header: "Status",
                cell: ({ status }) => (
                  <Badge variant={status === "RUNNING" ? "success" : status === "FAULT" ? "destructive" : "secondary"}>
                    {status.toLowerCase()}
                  </Badge>
                ),
              },
              { key: "flow", header: "Max flow", cell: (pump) => withUnit(pump.maxFlowRate, " m³/h") },
            ]}
            fields={[{ name: "maxFlowRate", label: "Max flow (m³/h)", isNumber: true }]}
            add={addTo("pumps")}
          />
          <AssetSection
            name="Valve"
            records={terminal.valves}
            columns={[
              {
                key: "state",
                header: "State",
                cell: ({ state }) => (
                  <Badge variant={state === "OPEN" ? "success" : state === "LOCKED" ? "destructive" : "secondary"}>
                    {state.toLowerCase()}
                  </Badge>
                ),
              },
            ]}
            fields={[]}
            add={addTo("valves")}
          />
        </>
      )}
    </div>
  );
}

function Overview({ terminal }: { terminal: TerminalDetail }) {
  const canManage = useHasRole(CAN_MANAGE);
  const [isEditing, setIsEditing] = useState(false);
  const counts = [
    ["Tanks", terminal._count.tanks],
    ["Berths", terminal._count.berths],
    ["Pipelines", terminal._count.pipelines],
    ["Pumps", terminal._count.pumps],
    ["Valves", terminal._count.valves],
  ];

  return (
    <div className="space-y-6">
      {isEditing ? (
        <RecordForm
          fields={TERMINAL_FIELDS}
          values={{ ...terminal }}
          submitLabel="Save"
          save={(values) => api.updateTerminal(terminal.id, values)}
          onDone={() => setIsEditing(false)}
        />
      ) : (
        <section className="bg-white rounded-xl border border-border p-4 sm:p-6 flex items-start justify-between gap-4">
          <div>
            <h2 className="font-semibold text-foreground">{terminal.name}</h2>
            <p className="text-sm text-muted-foreground mt-1">{terminal.description ?? "No description yet"}</p>
          </div>
          {canManage && (
            <Button size="sm" variant="outline" onClick={() => setIsEditing(true)}>
              <Edit3 className="w-4 h-4 mr-2" />
              Edit
            </Button>
          )}
        </section>
      )}

      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {counts.map(([label, count]) => (
          <div key={label} className="bg-white rounded-xl border border-border p-4 text-center">
            <p className="text-2xl font-bold text-foreground">{count}</p>
            <p className="text-xs text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>

      {terminal.tanks.length > 0 && (
        <section className="bg-white rounded-xl border border-border p-4 sm:p-6">
          <h2 className="font-semibold text-foreground mb-4">How full the tanks are</h2>
          <ul className="space-y-3">
            {terminal.tanks.map((tank) => {
              const { fillPct, alarm } = tankLevel(tank);
              return (
                <li key={tank.id} className="flex items-center gap-3 text-xs">
                  <span className="font-mono text-muted-foreground w-10">{tank.code}</span>
                  <span className="flex-1 h-3 bg-muted rounded-full overflow-hidden">
                    <span
                      className={cn("block h-full rounded-full", LEVEL_COLORS[alarm ?? "none"])}
                      style={{ width: `${fillPct}%` }}
                    />
                  </span>
                  <span className="font-medium text-foreground w-10 text-right">{fillPct}%</span>
                  <span className="text-muted-foreground w-20 text-right">{formatNumber(tank.currentLevelM3, 0)} m³</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
