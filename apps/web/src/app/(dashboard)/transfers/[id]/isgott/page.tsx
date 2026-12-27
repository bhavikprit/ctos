"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, Shield } from "lucide-react";
import { FormError, LoadState, SubPageHeader } from "@/components/common";
import { SignaturePanel } from "@/components/transfers/SignaturePanel";
import { Button, Input } from "@/components/ui";
import { useHasRole, useSave, useTransfer } from "@/hooks";
import { api } from "@/lib/api";
import {
  CAN_SUPERVISE,
  LOCKED_MESSAGE,
  involvesShip,
  isLocked,
  isSigned,
  unansweredItems,
} from "@/lib/transferRules";
import type { Checklist, TransferDetail } from "@/lib/types";
import { cn } from "@/lib/utils";

type Item = Checklist["items"][number];

const SECTIONS = [
  { section: "A", title: "Part A — Ship and shore, checked together" },
  { section: "B", title: "Part B — Terminal" },
];

const ANSWERS: { status: Item["status"]; label: string; name: string; selected: string }[] = [
  { status: "COMPLIANT", label: "Yes", name: "Yes", selected: "bg-emerald-600 text-white" },
  { status: "NON_COMPLIANT", label: "No", name: "No", selected: "bg-red-600 text-white" },
  { status: "NOT_APPLICABLE", label: "N/A", name: "Not applicable", selected: "bg-slate-600 text-white" },
];

export default function IsgottPage() {
  const { id } = useParams<{ id: string }>();
  const query = useTransfer(id);
  if (!query.data) return <LoadState what="Transfer" query={query} />;
  const transfer = query.data;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <SubPageHeader
        title="ISGOTT Safety Checklist"
        description={`${transfer.transferNumber} · based on the ISGOTT 7th Edition ship/shore checklist`}
        backHref={`/transfers/${id}`}
        backLabel="Back to transfer"
      />
      {transfer.isgottChecklist ? (
        <ChecklistView checklist={transfer.isgottChecklist} transfer={transfer} />
      ) : (
        <NoChecklist transfer={transfer} />
      )}
    </div>
  );
}

function NoChecklist({ transfer }: { transfer: TransferDetail }) {
  const canStart = useHasRole(CAN_SUPERVISE);
  const start = useSave(() => api.createIsgottChecklist(transfer.id));
  const text = !involvesShip(transfer.type)
    ? "No ship is involved in this transfer, so there is no ship/shore checklist."
    : isLocked(transfer.status)
      ? LOCKED_MESSAGE
      : "Pumping cannot start until this checklist is complete and signed by the terminal and the ship.";

  return (
    <div className="bg-white rounded-xl border border-border p-8 sm:p-12 text-center space-y-4">
      <Shield className="w-16 h-16 text-muted-foreground/20 mx-auto" />
      <h2 className="text-lg font-semibold text-foreground">No Checklist Yet</h2>
      <p className="text-sm text-muted-foreground max-w-md mx-auto">{text}</p>
      {involvesShip(transfer.type) && !isLocked(transfer.status) && canStart && (
        <Button size="lg" onClick={() => start.mutate(undefined)} disabled={start.isPending}>
          <Shield className="w-4 h-4 mr-2" />
          Start Checklist
        </Button>
      )}
      <FormError error={start.error} />
    </div>
  );
}

function ChecklistView({ checklist, transfer }: { checklist: Checklist; transfer: TransferDetail }) {
  const canEdit = useHasRole(CAN_SUPERVISE) && !isSigned(checklist) && !isLocked(transfer.status);
  const total = checklist.items.length;
  const open = unansweredItems(checklist);
  const refused = checklist.items.filter((item) => item.status === "NON_COMPLIANT").length;
  const signedByBoth = checklist.terminalSignedAt && checklist.vesselSignedAt;

  return (
    <>
      <div className="bg-white rounded-xl border border-border p-4">
        <div className="flex items-center justify-between mb-2 text-sm">
          <p className="text-muted-foreground">Answered</p>
          <p className="font-semibold text-foreground">
            {total - open} of {total}
          </p>
        </div>
        <div className="h-2.5 bg-muted rounded-full overflow-hidden">
          <div
            className="h-full bg-primary rounded-full transition-all duration-500"
            style={{ width: `${((total - open) / total) * 100}%` }}
          />
        </div>
      </div>

      {SECTIONS.map(({ section, title }) => {
        const items = checklist.items
          .filter((item) => item.section === section)
          .sort((a, b) => a.itemNumber - b.itemNumber);
        return (
          <section key={section} className="bg-white rounded-xl border border-border overflow-hidden">
            <div className="px-4 sm:px-5 py-4 border-b border-border bg-muted/30">
              <h2 className="font-semibold text-foreground">{title}</h2>
            </div>
            <ul className="divide-y divide-border">
              {items.map((item) => (
                <ChecklistItem key={item.id} item={item} checklistId={checklist.id} canEdit={canEdit} />
              ))}
            </ul>
          </section>
        );
      })}

      <section className="bg-white rounded-xl border border-border p-4 sm:p-5 space-y-4">
        <h2 className="font-semibold text-foreground">Signatures</h2>
        {refused > 0 && (
          <p className="flex items-start gap-2 text-sm text-red-700">
            <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
            {refused === 1 ? "One item is" : `${refused} items are`} not compliant. Settle this before signing.
          </p>
        )}
        <SignaturePanel
          terminal={{ name: checklist.terminalSignatory, signedAt: checklist.terminalSignedAt }}
          vessel={{ name: checklist.vesselSignatory, signedAt: checklist.vesselSignedAt }}
          blocker={open > 0 ? "Both sides can sign once every item is answered." : null}
          sign={(party, name) => api.signIsgottChecklist(checklist.id, party, name)}
        />
        {signedByBoth && transfer.status === "AWAITING_CHECKLIST" && (
          <div className="flex flex-wrap items-center gap-3 p-4 bg-emerald-50 border border-emerald-200 rounded-lg">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <p className="flex-1 text-sm text-emerald-900">Signed by both sides. The transfer can be marked ready.</p>
            <Button asChild variant="success">
              <Link href={`/transfers/${transfer.id}`}>Back to Transfer</Link>
            </Button>
          </div>
        )}
      </section>
    </>
  );
}

function ChecklistItem({ item, checklistId, canEdit }: { item: Item; checklistId: string; canEdit: boolean }) {
  const [comment, setComment] = useState(item.comment ?? "");
  // "No" is only saved together with its explanation.
  const [isExplaining, setIsExplaining] = useState(false);
  const save = useSave(
    (answer: { status: Item["status"]; comment?: string }) =>
      api.updateIsgottItem(checklistId, item.id, answer),
    () => setIsExplaining(false)
  );
  const shown = isExplaining ? "NON_COMPLIANT" : save.isPending ? save.variables.status : item.status;
  const answer = ANSWERS.find((entry) => entry.status === item.status);

  return (
    <li className="px-4 sm:px-5 py-3 space-y-2">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-foreground">
            <span className="text-muted-foreground mr-1.5">{item.itemNumber}.</span>
            {item.description}
          </p>
          {item.comment && !isExplaining && <p className="text-xs text-muted-foreground mt-1">{item.comment}</p>}
        </div>
        {canEdit ? (
          <div role="group" aria-label={item.description} className="flex items-center gap-1 flex-shrink-0">
            {ANSWERS.map(({ status, label, name, selected }) => (
              <button
                key={status}
                aria-label={name}
                aria-pressed={shown === status}
                disabled={save.isPending}
                onClick={() => (status === "NON_COMPLIANT" ? setIsExplaining(true) : save.mutate({ status }))}
                className={cn(
                  "h-9 min-w-[2.5rem] px-2 rounded-lg text-xs font-semibold transition-colors",
                  shown === status ? selected : "bg-muted text-muted-foreground hover:bg-slate-200"
                )}
              >
                {label}
              </button>
            ))}
          </div>
        ) : (
          <span
            className={cn(
              "text-xs font-semibold px-2 py-1 rounded-lg flex-shrink-0",
              answer ? answer.selected : "bg-muted text-muted-foreground"
            )}
          >
            {answer?.label ?? "Open"}
          </span>
        )}
      </div>
      {isExplaining && (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate({ status: "NON_COMPLIANT", comment });
          }}
        >
          <Input
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            placeholder="What is wrong?"
            aria-label="What is wrong?"
            required
            autoFocus
          />
          <Button disabled={save.isPending}>Save</Button>
          <Button type="button" variant="ghost" onClick={() => setIsExplaining(false)}>
            Cancel
          </Button>
        </form>
      )}
      <FormError error={save.error} />
    </li>
  );
}
