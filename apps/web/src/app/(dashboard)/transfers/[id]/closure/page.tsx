"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, Cylinder, FileText, Lock, Scale, Ship } from "lucide-react";
import { FormError, LoadState, SubPageHeader } from "@/components/common";
import { TRANSFER_STATUS } from "@/components/transfers/TransferStatusBadge";
import { Button, Field, Select, Textarea } from "@/components/ui";
import { useHasRole, useSave, useTransfer } from "@/hooks";
import { api } from "@/lib/api";
import { measured } from "@/lib/transferDisplay";
import {
  CAN_SUPERVISE,
  LOCKED_MESSAGE,
  TOLERANCE_PCT,
  closureBlocker,
  finalFiguresBlocker,
  formatNumber,
  involvesShip,
  isLocked,
  reconcile,
  statusWords,
} from "@/lib/transferRules";
import type { TransferDetail } from "@/lib/types";
import { cn } from "@/lib/utils";

const CATEGORIES: Record<string, string> = {
  METER_FAULT: "Meter fault",
  DENSITY_DIFFERENCE: "Density difference",
  TEMPERATURE_CORRECTION: "Temperature correction",
  SAMPLING_DISCREPANCY: "Sampling discrepancy",
  VESSEL_ERROR: "Vessel error",
  OTHER: "Other",
};

export default function ClosurePage() {
  const { id } = useParams<{ id: string }>();
  const query = useTransfer(id);
  if (!query.data) return <LoadState what="Transfer" query={query} />;
  const transfer = query.data;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <SubPageHeader
        title="Transfer Closure"
        description={transfer.transferNumber}
        backHref={`/transfers/${id}`}
        backLabel="Back to transfer"
      />
      <Figures transfer={transfer} />
      <Comparisons transfer={transfer} />
      <CloseTransfer transfer={transfer} />
    </div>
  );
}

function Figures({ transfer }: { transfer: TransferDetail }) {
  const { facts, shoreLabel, shipLabel, shore } = measured(transfer);
  const withShip = involvesShip(transfer.type);
  const figures = [
    {
      label: withShip ? "Bill of lading" : "Planned",
      value: transfer.plannedVolume,
      icon: FileText,
      color: "bg-blue-50 text-blue-500",
    },
    { label: shoreLabel, value: shore?.volumeM3, icon: Cylinder, color: "bg-emerald-50 text-emerald-500" },
    ...(withShip
      ? [{ label: shipLabel, value: facts.shipVolumeM3, icon: Ship, color: "bg-purple-50 text-purple-500" }]
      : []),
  ];

  return (
    <section className="bg-white rounded-xl border border-border overflow-hidden">
      <div className="px-5 py-4 border-b border-border bg-muted/30">
        <h2 className="font-semibold text-foreground flex items-center gap-2">
          <Scale className="w-4 h-4 text-blue-500" />
          {withShip ? "Three-Way Reconciliation" : "Reconciliation"}
        </h2>
      </div>
      <div className={cn("p-4 sm:p-5 grid gap-3 sm:gap-4", withShip ? "grid-cols-3" : "grid-cols-2")}>
        {figures.map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="p-3 sm:p-4 rounded-xl border border-border text-center">
            <div className={cn("w-10 h-10 rounded-full flex items-center justify-center mx-auto mb-2", color)}>
              <Icon className="w-5 h-5" />
            </div>
            <p className="text-xs text-muted-foreground mb-1">{label}</p>
            <p className="text-lg sm:text-xl font-bold text-foreground">{value == null ? "—" : formatNumber(value)}</p>
            <p className="text-xs text-muted-foreground">m³</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function Comparisons({ transfer }: { transfer: TransferDetail }) {
  const { facts } = measured(transfer);
  const { comparisons, worst } = reconcile(facts);
  if (comparisons.length === 0) return null;
  const { variance } = transfer;
  const isExplained = worst !== null && facts.explainedPct === worst.differencePct;

  return (
    <section className="bg-white rounded-xl border border-border p-4 sm:p-5 space-y-4">
      <div>
        <h2 className="font-semibold text-foreground">Differences</h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          Up to ±{TOLERANCE_PCT}% is within tolerance. Anything outside it needs an explanation.
        </p>
      </div>
      <ul className="divide-y divide-border">
        {comparisons.map(({ label, differenceM3, differencePct, withinTolerance }) => (
          <li key={label} className="py-2.5 flex items-center justify-between gap-4 text-sm">
            <span className="flex items-center gap-2 text-foreground">
              {withinTolerance ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600" />
              )}
              {label}
            </span>
            <span className="text-right">
              <span className="font-mono">{formatNumber(differenceM3)} m³</span>
              <span className={cn("ml-3 font-semibold", withinTolerance ? "text-emerald-700" : "text-amber-700")}>
                {differencePct}%
              </span>
            </span>
          </li>
        ))}
      </ul>
      {isExplained && variance && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
          <p className="text-xs font-medium text-emerald-800 mb-1">Explained: {CATEGORIES[variance.category]}</p>
          <p className="text-sm text-emerald-900">{variance.explanation}</p>
        </div>
      )}
      {worst && !worst.withinTolerance && !isExplained && !finalFiguresBlocker(facts) && !isLocked(transfer.status) && (
        <ExplainForm transfer={transfer} />
      )}
    </section>
  );
}

function ExplainForm({ transfer }: { transfer: TransferDetail }) {
  const canExplain = useHasRole(CAN_SUPERVISE);
  const [category, setCategory] = useState("");
  const [explanation, setExplanation] = useState("");
  const save = useSave(() => api.explainVariance(transfer.id, { category, explanation }));
  if (!canExplain) return null;

  return (
    <form
      className="p-4 bg-amber-50 rounded-lg border border-amber-200 space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate(undefined);
      }}
    >
      <p className="text-sm font-medium text-amber-900">Explain the difference before closing.</p>
      <Field label="Cause">
        <Select value={category} onChange={(event) => setCategory(event.target.value)} required>
          <option value="" disabled>
            Choose a cause
          </option>
          {Object.entries(CATEGORIES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Explanation">
        <Textarea
          rows={3}
          value={explanation}
          onChange={(event) => setExplanation(event.target.value)}
          placeholder="For example: product left in the ship's tanks, or a trim correction"
          required
        />
      </Field>
      <Button disabled={save.isPending}>Save Explanation</Button>
      <FormError error={save.error} />
    </form>
  );
}

function CloseTransfer({ transfer }: { transfer: TransferDetail }) {
  const canClose = useHasRole(CAN_SUPERVISE);
  const close = useSave(() => api.closeTransfer(transfer.id));
  const { facts } = measured(transfer);

  if (isLocked(transfer.status)) {
    return (
      <section className="bg-emerald-50 rounded-xl border border-emerald-200 p-6 text-center space-y-3">
        <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
        <p className="text-sm font-medium text-emerald-900">
          {TRANSFER_STATUS[transfer.status].label}. {LOCKED_MESSAGE}
        </p>
        {transfer.status === "COMPLETED" && (
          <Button asChild variant="outline">
            <Link href={`/transfers/${transfer.id}/certificate`}>Quantity Certificate</Link>
          </Button>
        )}
      </section>
    );
  }

  const blocker =
    transfer.status === "PENDING_CLOSURE"
      ? closureBlocker(facts)
      : `This transfer is ${statusWords(transfer.status)}. It can be closed once it has been submitted for closure.`;

  return (
    <section className="bg-white rounded-xl border border-border p-6 text-center space-y-4">
      <Lock className="w-8 h-8 text-muted-foreground/30 mx-auto" />
      <p className="text-sm text-muted-foreground">
        Closing locks the readings, figures and checklist for good. A quantity certificate can still be signed.
      </p>
      <Button size="lg" onClick={() => close.mutate(undefined)} disabled={Boolean(blocker) || !canClose || close.isPending}>
        <Lock className="w-4 h-4 mr-2" />
        Close Transfer Permanently
      </Button>
      {blocker ? (
        <p className="text-sm text-amber-800">{blocker}</p>
      ) : (
        !canClose && <p className="text-sm text-muted-foreground">Only a manager can close a transfer.</p>
      )}
      <FormError error={close.error} />
    </section>
  );
}
