"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertTriangle, Cylinder, Droplets, Package, ShieldCheck, Thermometer } from "lucide-react";
import { LoadState, StatusBadge, SubPageHeader, TANK_STATUS } from "@/components/common";
import { TransferStatusBadge } from "@/components/transfers/TransferStatusBadge";
import { useTank, useTransfers } from "@/hooks";
import { LEVEL_COLORS, tankLevel } from "@/lib/tankLevel";
import { endLabel, formatDateTime, withUnit } from "@/lib/transferDisplay";
import { formatNumber, isLocked, statusWords, transferTankCodes } from "@/lib/transferRules";
import type { TankDetail } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function TankDetailPage() {
  const { id } = useParams<{ id: string }>();
  const query = useTank(id);
  if (!query.data) return <LoadState what="Tank" query={query} />;
  const tank = query.data;
  const { hlaPct, hhlaPct, alarm } = tankLevel(tank);

  const specifications = [
    ["Tank type", tank.tankType ?? "—"],
    ["Heated", tank.heated ? "Yes" : "No"],
    ["High level alarm (HLA)", `${formatNumber(tank.hlaM3)} m³ (${hlaPct}%)`],
    ["High-high level alarm (HHLA)", `${formatNumber(tank.hhlaM3)} m³ (${hhlaPct}%)`],
  ];

  return (
    <div className="space-y-6">
      <SubPageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {tank.code}
            <StatusBadge status={tank.status} styles={TANK_STATUS} />
          </span>
        }
        description={`${tank.name} · Capacity ${formatNumber(tank.capacityM3)} m³`}
        backHref="/tanks"
        backLabel="Back to tanks"
      />

      {alarm && (
        <p
          className={cn(
            "flex items-center gap-2 p-4 rounded-xl border text-sm font-medium",
            alarm === "HHLA" ? "bg-red-50 border-red-200 text-red-800" : "bg-amber-50 border-amber-200 text-amber-900"
          )}
        >
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          {alarm === "HHLA" ? "High-high level alarm (HHLA)" : "High level alarm (HLA)"}: {formatNumber(tank.currentLevelM3)} m³ in
          the tank
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 space-y-6">
          <TankPicture tank={tank} />

          <section className="bg-white rounded-xl border border-border p-4 sm:p-6">
            <h2 className="font-semibold text-foreground mb-4">Specifications</h2>
            <dl className="grid grid-cols-2 gap-4">
              {specifications.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="text-sm font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="bg-white rounded-xl border border-border p-4 sm:p-6">
            <h2 className="font-semibold text-foreground mb-4 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              Approved Products
            </h2>
            <div className="flex flex-wrap gap-2">
              {tank.compatibleProducts.length === 0 && <p className="text-sm text-muted-foreground">None yet</p>}
              {tank.compatibleProducts.map(({ product }) => (
                <span
                  key={product.id}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-800 rounded-lg text-xs font-medium border border-emerald-200"
                >
                  <Package className="w-3 h-3" />
                  {product.name}
                </span>
              ))}
            </div>
          </section>
        </div>

        <div className="space-y-6">
          <TankTransfers code={tank.code} />

          <section className="bg-white rounded-xl border border-border overflow-hidden">
            <h2 className="font-semibold text-foreground px-5 py-4 border-b border-border">Recent Readings</h2>
            {tank.ullageReadings.length === 0 && <p className="p-5 text-sm text-muted-foreground">No readings yet</p>}
            <ul className="divide-y divide-border">
              {tank.ullageReadings.map((reading) => (
                <li key={reading.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm text-foreground first-letter:uppercase">{statusWords(reading.readingType)} reading</p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(reading.timestamp)}</p>
                  </div>
                  <p className="text-sm font-mono text-right">
                    {formatNumber(reading.valueM3)} m³
                    {reading.temperatureC !== null && (
                      <span className="block text-xs text-muted-foreground">{formatNumber(reading.temperatureC)}°C</span>
                    )}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

function TankPicture({ tank }: { tank: TankDetail }) {
  const { fillPct, hlaPct, hhlaPct, alarm } = tankLevel(tank);
  const metrics = [
    { label: "Current level", value: `${formatNumber(tank.currentLevelM3)} m³`, icon: Droplets, color: "text-blue-500" },
    { label: "Capacity", value: `${formatNumber(tank.capacityM3)} m³`, icon: Cylinder, color: "text-emerald-500" },
    { label: "Room left", value: `${formatNumber(tank.availableCapacity)} m³`, icon: Cylinder, color: "text-purple-500" },
    {
      label: "Temperature",
      value: withUnit(tank.temperatureC, "°C"),
      icon: Thermometer,
      color: "text-orange-500",
    },
  ];
  const markers = [
    { label: "HLA", pct: hlaPct, line: "border-amber-400", text: "text-amber-700" },
    { label: "HHLA", pct: hhlaPct, line: "border-red-400", text: "text-red-600" },
  ];

  return (
    <section className="bg-white rounded-xl border border-border p-4 sm:p-6">
      <h2 className="font-semibold text-foreground mb-4">Tank Level</h2>
      <div className="flex flex-col sm:flex-row items-center sm:items-end gap-6 sm:gap-8">
        <div className="relative w-32 h-48 flex-shrink-0 mr-10">
          <div className="absolute inset-0 border-2 border-slate-300 rounded-b-2xl rounded-t-lg overflow-hidden bg-slate-50">
            <div
              className={cn("absolute bottom-0 inset-x-0 opacity-50", LEVEL_COLORS[alarm ?? "none"])}
              style={{ height: `${fillPct}%` }}
            />
            <span className="absolute inset-0 flex items-center justify-center text-2xl font-bold text-slate-700">
              {fillPct}%
            </span>
          </div>
          {markers.map(({ label, pct, line, text }) => (
            <div key={label} className="absolute left-0 -right-10 flex items-center h-0" style={{ bottom: `${pct}%` }}>
              <span className={cn("w-32 border-t-2 border-dashed", line)} />
              <span className={cn("ml-1 text-[10px] leading-none font-bold", text)}>{label}</span>
            </div>
          ))}
        </div>
        <dl className="w-full flex-1 grid grid-cols-2 gap-3 sm:gap-4">
          {metrics.map(({ label, value, icon: Icon, color }) => (
            <div key={label} className="p-3 bg-muted/30 rounded-lg">
              <dt className="flex items-center gap-1.5 mb-1 text-xs text-muted-foreground">
                <Icon className={cn("w-3.5 h-3.5", color)} />
                {label}
              </dt>
              <dd className="text-base sm:text-lg font-bold text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/** The transfers this tank is part of that are not finished yet. */
function TankTransfers({ code }: { code: string }) {
  const transfers = useTransfers();
  const open = (transfers.data?.data ?? []).filter(
    (transfer) => !isLocked(transfer.status) && transferTankCodes(transfer).includes(code)
  );
  return (
    <section className="bg-white rounded-xl border border-border p-5">
      <h2 className="font-semibold text-foreground mb-3">Current Transfers</h2>
      {open.length === 0 && <p className="text-sm text-muted-foreground">No transfer is using this tank.</p>}
      <ul className="space-y-3">
        {open.map((transfer) => (
          <li key={transfer.id}>
            <Link
              href={`/transfers/${transfer.id}`}
              className="block p-3 rounded-lg border border-border hover:bg-muted/30 transition-colors"
            >
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium text-foreground">{transfer.transferNumber}</span>
                <TransferStatusBadge status={transfer.status} />
              </span>
              <span className="block text-xs text-muted-foreground mt-1">
                {endLabel(transfer, "source")} → {endLabel(transfer, "dest")}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
