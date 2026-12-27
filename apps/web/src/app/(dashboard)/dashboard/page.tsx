"use client";

import Link from "next/link";
import { Activity, AlertTriangle, ArrowRightLeft, ChevronRight, Cylinder, Gauge, Plus, Ship } from "lucide-react";
import { LoadState } from "@/components/common";
import { TankTile } from "@/components/tanks/TankTile";
import { EventList } from "@/components/transfers/EventList";
import { TRANSFER_STATUS, TransferStatusBadge } from "@/components/transfers/TransferStatusBadge";
import { Button } from "@/components/ui";
import { useActivity, useHasRole, useTanks, useTransfers, useVesselCalls } from "@/hooks";
import { tankLevel } from "@/lib/tankLevel";
import { endLabel, progressPct } from "@/lib/transferDisplay";
import { CAN_PLAN, formatNumber, isLocked } from "@/lib/transferRules";
import type { TransferSummary } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores";

const PLANNING_ACTIONS = [
  { href: "/vessels/new", label: "New Vessel Call", hint: "Register arrival", icon: Ship, color: "bg-purple-50 text-purple-600" },
  { href: "/transfers/new", label: "New Transfer", hint: "Setup operation", icon: ArrowRightLeft, color: "bg-blue-50 text-blue-600" },
];
const ACTIONS = [
  { href: "/diagram", label: "Terminal Diagram", hint: "Visual overview", icon: Activity, color: "bg-emerald-50 text-emerald-600" },
  { href: "/settings", label: "Settings", hint: "Configure terminal", icon: Gauge, color: "bg-slate-100 text-slate-600" },
];

export default function DashboardPage() {
  const user = useAuthStore((state) => state.user);
  const canPlan = useHasRole(CAN_PLAN);
  const transfers = useTransfers();
  const vesselCalls = useVesselCalls();
  const tanks = useTanks();
  const activity = useActivity(8);
  if (!transfers.data) return <LoadState what="Transfers" query={transfers} />;
  if (!vesselCalls.data) return <LoadState what="Vessel calls" query={vesselCalls} />;
  if (!tanks.data) return <LoadState what="Tanks" query={tanks} />;

  const now = new Date();
  const active = transfers.data.data.filter((transfer) => !isLocked(transfer.status));
  const pumping = active.filter((transfer) => transfer.status === "IN_PROGRESS").length;
  const calls = vesselCalls.data.data;
  const inPort = calls.filter((call) => ["ARRIVED", "BERTHED", "OPERATIONS"].includes(call.status)).length;
  const expected = calls.filter((call) => call.status === "SCHEDULED").length;
  const available = tanks.data.filter((tank) => tank.status === "AVAILABLE").length;
  const alarms = tanks.data.filter((tank) => tankLevel(tank).alarm !== null);

  const stats = [
    {
      label: "Active Transfers",
      value: active.length,
      note: `${pumping} pumping`,
      icon: ArrowRightLeft,
      color: "bg-blue-50 text-blue-600",
      href: "/transfers",
    },
    {
      label: "Ships in Port",
      value: inPort,
      note: `${expected} expected`,
      icon: Ship,
      color: "bg-purple-50 text-purple-600",
      href: "/vessels",
    },
    {
      label: "Tanks Available",
      value: `${available}/${tanks.data.length}`,
      note: "ready to use",
      icon: Cylinder,
      color: "bg-emerald-50 text-emerald-600",
      href: "/tanks",
    },
    {
      label: "Level Alarms",
      value: alarms.length,
      note: alarms.map((tank) => tank.code).join(", ") || "none",
      icon: AlertTriangle,
      color: "bg-amber-50 text-amber-600",
      href: alarms.length === 1 ? `/tanks/${alarms[0].id}` : "/tanks",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            Good {now.getHours() < 12 ? "morning" : now.getHours() < 18 ? "afternoon" : "evening"}
            {user && `, ${user.name.split(" ")[0]}`}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Terminal overview — {now.toLocaleDateString("en-US", { dateStyle: "full" })}
          </p>
        </div>
        {canPlan && (
          <div className="flex flex-wrap items-center gap-3">
            <Button asChild variant="outline">
              <Link href="/vessels/new">
                <Ship className="w-4 h-4 mr-2" />
                New Vessel Call
              </Link>
            </Button>
            <Button asChild>
              <Link href="/transfers/new">
                <Plus className="w-4 h-4 mr-2" />
                New Transfer
              </Link>
            </Button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map(({ label, value, note, icon: Icon, color, href }) => (
          <Link
            key={label}
            href={href}
            className="bg-white rounded-xl border border-border p-4 sm:p-5 hover:shadow-md transition-all"
          >
            <div className={cn("w-10 h-10 rounded-lg flex items-center justify-center mb-3", color)}>
              <Icon className="w-5 h-5" />
            </div>
            <p className="text-2xl font-bold text-foreground">{value}</p>
            <div className="flex flex-wrap items-center justify-between gap-x-2 mt-1 text-xs text-muted-foreground">
              <p>{label}</p>
              <p className="font-medium">{note}</p>
            </div>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <section className="lg:col-span-2 bg-white rounded-xl border border-border overflow-hidden">
          <CardHeading title="Active Transfers" href="/transfers" />
          {active.length === 0 && <p className="p-8 text-center text-sm text-muted-foreground">No active transfers</p>}
          <div className="divide-y divide-border">
            {active.map((transfer) => (
              <ActiveTransfer key={transfer.id} transfer={transfer} />
            ))}
          </div>
        </section>

        <section className="bg-white rounded-xl border border-border overflow-hidden">
          <CardHeading title="Recent Activity" href="/activity" />
          {activity.data ? <EventList events={activity.data} /> : <LoadState what="Activity" query={activity} />}
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <section className="bg-white rounded-xl border border-border overflow-hidden">
          <CardHeading title="Tank Farm Overview" href="/tanks" />
          <div className="p-4 sm:p-5 grid grid-cols-3 sm:grid-cols-6 gap-2">
            {tanks.data.map((tank) => (
              <TankTile key={tank.id} tank={tank} />
            ))}
          </div>
        </section>

        <section className="bg-white rounded-xl border border-border p-4 sm:p-5">
          <h2 className="font-semibold text-foreground mb-4">Quick Actions</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[...(canPlan ? PLANNING_ACTIONS : []), ...ACTIONS].map(({ href, label, hint, icon: Icon, color }) => (
              <Link
                key={href}
                href={href}
                className="flex items-center gap-3 p-3 rounded-lg border border-input hover:bg-muted/50 transition-colors"
              >
                <div className={cn("w-9 h-9 rounded-lg flex items-center justify-center", color)}>
                  <Icon className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">{label}</p>
                  <p className="text-xs text-muted-foreground">{hint}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function CardHeading({ title, href }: { title: string; href: string }) {
  return (
    <div className="px-4 sm:px-5 py-4 border-b border-border flex items-center justify-between">
      <h2 className="font-semibold text-foreground">{title}</h2>
      <Link href={href} aria-label={`View all: ${title}`} className="text-xs text-primary font-medium hover:underline">
        View All →
      </Link>
    </div>
  );
}

function ActiveTransfer({ transfer }: { transfer: TransferSummary }) {
  const { icon: Icon, className } = TRANSFER_STATUS[transfer.status];
  const progress = progressPct(transfer);
  return (
    <Link
      href={`/transfers/${transfer.id}`}
      className="px-4 sm:px-5 py-4 flex items-center justify-between gap-4 hover:bg-muted/30 transition-colors"
    >
      <div className="flex items-center gap-4 min-w-0">
        <div className={cn("w-10 h-10 rounded-lg hidden sm:flex items-center justify-center flex-shrink-0", className)}>
          <Icon className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-foreground">{transfer.transferNumber}</p>
            <TransferStatusBadge status={transfer.status} />
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {[transfer.parcel?.product.name, `${endLabel(transfer, "source")} → ${endLabel(transfer, "dest")}`]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-6 flex-shrink-0">
        <div className="text-right hidden md:block">
          <p className="text-xs text-muted-foreground">Flow Rate</p>
          <p className="text-sm font-bold text-foreground">
            {transfer.flowRateM3h ? `${formatNumber(transfer.flowRateM3h)} m³/h` : "—"}
          </p>
        </div>
        <div className="w-16 sm:w-24">
          <p className="text-xs font-bold text-foreground text-right mb-1">{progress}%</p>
          <div className="h-1.5 bg-muted rounded-full overflow-hidden">
            <div className="h-full rounded-full bg-blue-500" style={{ width: `${progress}%` }} />
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-muted-foreground hidden sm:block" />
      </div>
    </Link>
  );
}
