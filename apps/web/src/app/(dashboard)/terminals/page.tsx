"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Anchor, Building2, ChevronRight, CircleDot, Cylinder, Gauge, GitBranch, MapPin, Plus } from "lucide-react";
import { LoadState } from "@/components/common";
import { RecordForm, TERMINAL_FIELDS } from "@/components/terminals/RecordForm";
import { Button } from "@/components/ui";
import { useHasRole, useTerminals } from "@/hooks";
import { api } from "@/lib/api";
import { CAN_MANAGE } from "@/lib/transferRules";
import { cn } from "@/lib/utils";

const ASSETS = [
  { key: "tanks", label: "Tanks", icon: Cylinder, color: "text-emerald-500" },
  { key: "berths", label: "Berths", icon: Anchor, color: "text-blue-500" },
  { key: "pipelines", label: "Pipelines", icon: GitBranch, color: "text-purple-500" },
  { key: "pumps", label: "Pumps", icon: Gauge, color: "text-orange-500" },
  { key: "valves", label: "Valves", icon: CircleDot, color: "text-amber-500" },
] as const;

export default function TerminalsPage() {
  const router = useRouter();
  const canManage = useHasRole(CAN_MANAGE);
  const query = useTerminals();
  const [isAdding, setIsAdding] = useState(false);
  if (!query.data) return <LoadState what="Terminals" query={query} />;
  const terminals = query.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Terminal Management</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {terminals.length} terminal{terminals.length === 1 ? "" : "s"} configured
          </p>
        </div>
        {canManage && !isAdding && (
          <Button onClick={() => setIsAdding(true)}>
            <Plus className="w-4 h-4 mr-2" />
            Add Terminal
          </Button>
        )}
      </div>

      {isAdding && (
        <RecordForm
          fields={TERMINAL_FIELDS}
          submitLabel="Create Terminal"
          save={async (values) => router.push(`/terminals/${(await api.createTerminal(values)).id}`)}
          onDone={() => setIsAdding(false)}
        />
      )}

      <div className="grid grid-cols-1 gap-4">
        {terminals.map((terminal) => (
          <Link
            key={terminal.id}
            href={`/terminals/${terminal.id}`}
            className="group block bg-white rounded-xl border border-border p-4 sm:p-6 hover:shadow-lg transition-all"
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center flex-shrink-0">
                  <Building2 className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-foreground group-hover:text-primary transition-colors">{terminal.name}</h2>
                  <p className="flex flex-wrap items-center gap-2 mt-0.5 text-xs text-muted-foreground">
                    <span className="font-mono bg-muted px-1.5 py-0.5 rounded">{terminal.code}</span>
                    {terminal.location && (
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        {terminal.location}
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-muted-foreground group-hover:text-primary transition-colors" />
            </div>
            {terminal.description && <p className="text-sm text-muted-foreground mb-4">{terminal.description}</p>}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {ASSETS.map(({ key, label, icon: Icon, color }) => (
                <div key={key} className="flex items-center gap-2 px-3 py-2 bg-muted/30 rounded-lg">
                  <Icon className={cn("w-4 h-4", color)} />
                  <div>
                    <p className="text-sm font-bold text-foreground">{terminal._count[key]}</p>
                    <p className="text-xs text-muted-foreground">{label}</p>
                  </div>
                </div>
              ))}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
