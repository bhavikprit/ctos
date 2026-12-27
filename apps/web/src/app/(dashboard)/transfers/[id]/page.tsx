"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Activity, ArrowRightLeft, CheckCircle2, ChevronRight, FileText, Shield } from "lucide-react";
import { LoadState, SubPageHeader } from "@/components/common";
import { EmergencyStop } from "@/components/transfers/EmergencyStop";
import { EventList } from "@/components/transfers/EventList";
import { NextStep } from "@/components/transfers/NextStep";
import { RecordPanel } from "@/components/transfers/RecordPanel";
import { TransferStatusBadge } from "@/components/transfers/TransferStatusBadge";
import { useTransfer } from "@/hooks";
import { TRANSFER_TYPES, endLabel, formatDateTime, measured, progressPct } from "@/lib/transferDisplay";
import { formatNumber, involvesShip, reconcile } from "@/lib/transferRules";
import type { TransferDetail } from "@/lib/types";
import { cn } from "@/lib/utils";

const DOCUMENTS = [
  { path: "diagram", label: "Diagram", description: "Flow Visualization", icon: ArrowRightLeft, shipOnly: false },
  { path: "isgott", label: "ISGOTT Checklist", description: "Ship/Shore Safety", icon: Shield, shipOnly: true },
  { path: "closure", label: "Transfer Closure", description: "3-Way Reconciliation", icon: CheckCircle2, shipOnly: false },
  { path: "certificate", label: "Quantity Certificate", description: "Volume at 15°C", icon: FileText, shipOnly: false },
];

export default function TransferDetailPage() {
  const { id } = useParams<{ id: string }>();
  const query = useTransfer(id);
  if (!query.data) return <LoadState what="Transfer" query={query} />;
  const transfer = query.data;

  return (
    <div className="space-y-6">
      <SubPageHeader
        backHref="/transfers"
        backLabel="Back to transfers"
        title={
          <span className="flex flex-wrap items-center gap-3">
            {transfer.transferNumber}
            <TransferStatusBadge status={transfer.status} />
          </span>
        }
        description={[
          TRANSFER_TYPES[transfer.type],
          transfer.parcel?.product.name,
          transfer.parcel?.vesselCall.vesselName,
        ]
          .filter(Boolean)
          .join(" · ")}
      />
      <EmergencyStop transfer={transfer} />
      <NextStep transfer={transfer} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <RecordPanel transfer={transfer} />
          <Details transfer={transfer} />
          <Documents transfer={transfer} />
        </div>
        <section className="bg-white rounded-xl border border-border overflow-hidden self-start" aria-label="Event timeline">
          <div className="p-5 border-b border-border">
            <h2 className="font-semibold text-foreground">Event Timeline</h2>
            <p className="text-xs text-muted-foreground mt-0.5">{transfer.events.length} events</p>
          </div>
          <div className="overflow-y-auto max-h-[600px]">
            <EventList events={transfer.events} />
          </div>
        </section>
      </div>
    </div>
  );
}

function Details({ transfer }: { transfer: TransferDetail }) {
  const { facts, shoreLabel, shipLabel, shore } = measured(transfer);
  const { comparisons, status } = reconcile(facts);
  const gap = comparisons.find((entry) => entry.label === "Shore vs ship");
  const progress = progressPct(transfer);
  const volume = (value: number | null | undefined) => (value == null ? "—" : `${formatNumber(value)} m³`);

  const details: [label: string, value: React.ReactNode][] = [
    ["Source", endLabel(transfer, "source")],
    ["Destination", endLabel(transfer, "dest")],
    ["Planned Volume", volume(transfer.plannedVolume)],
    [
      "Flow Rate",
      <span key="flow" className="flex items-center gap-1">
        <Activity className="w-3 h-3 text-blue-500" />
        {transfer.flowRateM3h ? `${formatNumber(transfer.flowRateM3h)} m³/h` : "—"}
      </span>,
    ],
    [shoreLabel, volume(shore?.volumeM3)],
    ...(involvesShip(transfer.type)
      ? ([
          [shipLabel, volume(facts.shipVolumeM3)],
          [
            "Shore vs Ship",
            gap ? (
              <span
                key="gap"
                className={cn(status === "critical" ? "text-red-600" : status === "warning" && "text-amber-700")}
              >
                {formatNumber(gap.differenceM3)} m³ ({gap.differencePct}%)
              </span>
            ) : (
              "—"
            ),
          ],
        ] as [string, React.ReactNode][])
      : []),
    ["Started", formatDateTime(transfer.startTime)],
    ["Finished", formatDateTime(transfer.endTime)],
  ];

  return (
    <section className="bg-white rounded-xl border border-border p-4 sm:p-5" aria-label="Transfer details">
      <h2 className="font-semibold text-foreground mb-4">Transfer Details</h2>
      <dl className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {details.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-medium text-sm">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-5">
        <div className="flex justify-between text-xs text-muted-foreground mb-1">
          <span>Progress</span>
          <span className="font-semibold text-foreground">{progress}%</span>
        </div>
        <div className="h-3 bg-muted rounded-full overflow-hidden">
          <div className="h-full bg-blue-500 rounded-full transition-all duration-500" style={{ width: `${progress}%` }} />
        </div>
      </div>
    </section>
  );
}

function Documents({ transfer }: { transfer: TransferDetail }) {
  return (
    <section className="bg-white rounded-xl border border-border p-4 sm:p-5" aria-label="Documents and compliance">
      <h2 className="font-semibold text-foreground mb-4">Documents & Compliance</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {DOCUMENTS.filter((entry) => !entry.shipOnly || involvesShip(transfer.type)).map(
          ({ path, label, description, icon: Icon }) => (
            <Link
              key={path}
              href={`/transfers/${transfer.id}/${path}`}
              className="flex items-center gap-3 p-3 rounded-lg border border-input hover:bg-muted/50 transition-colors group"
            >
              <div className="w-9 h-9 rounded-lg bg-blue-50 flex items-center justify-center flex-shrink-0">
                <Icon className="w-4 h-4 text-blue-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-foreground">{label}</p>
                <p className="text-xs text-muted-foreground">{description}</p>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />
            </Link>
          )
        )}
      </div>
    </section>
  );
}
