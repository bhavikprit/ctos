"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileText, Flag, Pause, Play, Scale, Shield, XCircle, type LucideIcon } from "lucide-react";
import { FormError } from "@/components/common";
import { Button, Field, Input, type ButtonProps } from "@/components/ui";
import { useSave } from "@/hooks";
import { api } from "@/lib/api";
import {
  CAN_SUPERVISE,
  LOCKED_MESSAGE,
  factsFrom,
  involvesShip,
  rolesForMove,
  transitionBlocker,
  type Role,
  type TransferStatus,
} from "@/lib/transferRules";
import type { TransferDetail } from "@/lib/types";
import { useAuthStore } from "@/stores";

interface Move {
  label: string;
  icon: LucideIcon;
  variant?: ButtonProps["variant"];
  /** The status to move to. Two in a row when the step between needs nothing. */
  to: TransferStatus[];
  /** Asks for a reason first, which goes into the event log. */
  asksReason?: "required" | "optional";
}

interface Step {
  text: string;
  /** Why the next move is not possible yet. */
  blocker?: string | null;
  moves?: Move[];
  link?: { href: string; label: string; icon: LucideIcon };
}

const RESUME: Move = { label: "Resume", icon: Play, variant: "success", to: ["IN_PROGRESS"], asksReason: "required" };
const TERMINATE: Move = {
  label: "Terminate",
  icon: XCircle,
  variant: "destructive",
  to: ["TERMINATED"],
  asksReason: "required",
};

function stepFor(transfer: TransferDetail): Step {
  const facts = factsFrom(transfer);
  const base = `/transfers/${transfer.id}`;
  const checklist = { href: `${base}/isgott`, label: "Open checklist", icon: Shield };

  switch (transfer.status) {
    case "PLANNED":
      return involvesShip(transfer.type)
        ? { text: "Go through the ISGOTT ship/shore safety checklist with the ship's officer.", link: checklist }
        : {
            text: "No ship is involved, so there is no ISGOTT checklist to sign.",
            moves: [
              { label: "Mark Ready", icon: CheckCircle2, variant: "success", to: ["AWAITING_CHECKLIST", "READY"] },
            ],
          };
    case "AWAITING_CHECKLIST": {
      const blocker = transitionBlocker(facts, "READY");
      return blocker
        ? { text: "Pumping cannot start until both sides have signed the checklist.", blocker, link: checklist }
        : {
            text: involvesShip(transfer.type)
              ? "The checklist is complete and signed by both sides."
              : "No ship is involved, so there is no ISGOTT checklist to sign.",
            moves: [{ label: "Mark Ready", icon: CheckCircle2, variant: "success", to: ["READY"] }],
          };
    }
    case "READY":
      return {
        text: "Take the opening reading, then start pumping.",
        blocker: transitionBlocker(facts, "IN_PROGRESS"),
        moves: [{ label: "Start Transfer", icon: Play, variant: "success", to: ["IN_PROGRESS"] }],
      };
    case "IN_PROGRESS":
      return {
        text: "Pumping. Record the flow rate, tank level and ship's figure as it goes.",
        moves: [
          { label: "Finish Pumping", icon: Flag, to: ["COMPLETING"] },
          { label: "Pause", icon: Pause, variant: "warning", to: ["PAUSED"], asksReason: "optional" },
        ],
      };
    case "PAUSED":
      return {
        text: "Stopped. A supervisor has to give a reason before pumping resumes.",
        blocker: transitionBlocker(facts, "IN_PROGRESS"),
        moves: [RESUME, TERMINATE],
      };
    case "COMPLETING":
      return {
        text: "Pumping has finished. Record the closing reading and the ship's final figure.",
        blocker: transitionBlocker(facts, "PENDING_CLOSURE"),
        moves: [{ label: "Submit for Closure", icon: FileText, to: ["PENDING_CLOSURE"] }],
      };
    case "PENDING_CLOSURE":
      return {
        text: "All figures are in. Compare them, explain any difference outside tolerance and close the transfer.",
        blocker: transitionBlocker(facts, "COMPLETED"),
        link: { href: `${base}/closure`, label: "Reconcile and Close", icon: Scale },
      };
    default:
      return { text: LOCKED_MESSAGE };
  }
}

export function NextStep({ transfer }: { transfer: TransferDetail }) {
  const router = useRouter();
  const role = useAuthStore((state) => state.user?.role);
  const [asking, setAsking] = useState<Move | null>(null);
  const [reason, setReason] = useState("");
  const step = stepFor(transfer);

  const move = useSave(
    async ({ to, reason: why }: { to: TransferStatus[]; reason?: string }) => {
      for (const status of to) await api.updateTransferStatus(transfer.id, status, why);
    },
    () => {
      setAsking(null);
      setReason("");
    }
  );
  const startChecklist = useSave(
    () => api.createIsgottChecklist(transfer.id),
    () => router.push(`/transfers/${transfer.id}/isgott`)
  );

  const mayUse = (roles: Role[]) => role !== undefined && roles.includes(role);
  const moves = step.moves ?? [];
  const allowed = moves.filter((entry) => mayUse(rolesForMove(transfer.status, entry.to[0])));
  const needsNewChecklist = transfer.status === "PLANNED" && step.link && !transfer.isgottChecklist;

  return (
    <section className="bg-white rounded-xl border border-border p-4 sm:p-5 space-y-3" aria-label="Next step">
      <h2 className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Next step</h2>
      <p className="text-sm text-foreground">{step.text}</p>
      {step.blocker && <p className="text-sm font-medium text-amber-800">{step.blocker}</p>}

      <div className="flex flex-wrap gap-3">
        {needsNewChecklist && mayUse(CAN_SUPERVISE) && (
          <Button onClick={() => startChecklist.mutate(undefined)} disabled={startChecklist.isPending}>
            <Shield className="w-4 h-4 mr-2" />
            Start Checklist
          </Button>
        )}
        {step.link && !needsNewChecklist && (
          <Button asChild>
            <Link href={step.link.href}>
              <step.link.icon className="w-4 h-4 mr-2" />
              {step.link.label}
            </Link>
          </Button>
        )}
        {allowed.map((entry) => (
          <Button
            key={entry.label}
            variant={entry.variant}
            // A blocked move stays visible, except the one that ends the transfer for good.
            disabled={move.isPending || (Boolean(step.blocker) && entry !== TERMINATE)}
            onClick={() => (entry.asksReason ? setAsking(entry) : move.mutate({ to: entry.to }))}
          >
            <entry.icon className="w-4 h-4 mr-2" />
            {entry.label}
          </Button>
        ))}
      </div>
      {moves.length > 0 && allowed.length === 0 && (
        <p className="text-sm text-muted-foreground">Your role can follow this transfer but not move it on.</p>
      )}

      {asking && (
        <form
          className="p-4 bg-muted/40 rounded-lg flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            move.mutate({ to: asking.to, reason });
          }}
        >
          <Field
            label={`Reason to ${asking.label.toLowerCase()}${asking.asksReason === "optional" ? " (optional)" : ""}`}
            className="flex-1 min-w-[12rem]"
          >
            <Input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              required={asking.asksReason === "required"}
              autoFocus
            />
          </Field>
          <Button variant={asking.variant} disabled={move.isPending}>
            {asking.label}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setAsking(null)}>
            Cancel
          </Button>
        </form>
      )}
      <FormError error={move.error ?? startChecklist.error} />
    </section>
  );
}
