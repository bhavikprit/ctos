"use client";

import { useState } from "react";
import { Droplets, Gauge, MessageSquare, Ship, type LucideIcon } from "lucide-react";
import { FormError } from "@/components/common";
import { Button, Field, Input, Select } from "@/components/ui";
import { useHasRole, useSave, useTanks } from "@/hooks";
import { api } from "@/lib/api";
import {
  CAN_OPERATE,
  CAN_SUPERVISE,
  CAN_WRITE,
  canRecordShipFigure,
  factsFrom,
  finalFiguresBlocker,
  formatNumber,
  isLocked,
  lastReading,
  openReadingTypes,
  shoreFigure,
  transferTankCodes,
} from "@/lib/transferRules";
import type { TransferDetail } from "@/lib/types";

type FormName = "flow" | "reading" | "ship" | "message";

interface FormProps {
  transfer: TransferDetail;
  onSaved: () => void;
}

const FORMS: Record<FormName, { label: string; icon: LucideIcon; iconColor: string; Form: React.FC<FormProps> }> = {
  flow: { label: "Flow Rate", icon: Gauge, iconColor: "text-blue-500", Form: FlowRateForm },
  reading: { label: "Tank Reading", icon: Droplets, iconColor: "text-emerald-500", Form: ReadingForm },
  ship: { label: "Ship's Figure", icon: Ship, iconColor: "text-purple-500", Form: ShipFigureForm },
  message: { label: "Message", icon: MessageSquare, iconColor: "text-slate-500", Form: MessageForm },
};

/** Everything that can be recorded at this stage. Opens the form that is needed to move on. */
export function RecordPanel({ transfer }: { transfer: TransferDetail }) {
  const canOperate = useHasRole(CAN_OPERATE);
  const canSupervise = useHasRole(CAN_SUPERVISE);
  const canWrite = useHasRole(CAN_WRITE);
  const [chosen, setChosen] = useState<FormName | "none" | null>(null);

  const facts = factsFrom(transfer);
  const readingTypes = openReadingTypes(facts);
  const available: Record<FormName, boolean> = {
    flow: canOperate && transfer.status === "IN_PROGRESS",
    reading: canOperate && readingTypes.length > 0,
    ship: canSupervise && canRecordShipFigure(transfer),
    message: canWrite && !isLocked(transfer.status),
  };
  const names = (Object.keys(FORMS) as FormName[]).filter((name) => available[name]);
  if (names.length === 0) return null;

  const needsReading =
    (transfer.status === "READY" && transferTankCodes(facts).some((code) => !lastReading(facts, code, "opening"))) ||
    (transfer.status === "COMPLETING" && transferTankCodes(facts).length > 0 && !shoreFigure(facts)?.final);
  const needsShipFigure = transfer.status === "COMPLETING" && !needsReading && finalFiguresBlocker(facts) !== null;
  const needed = needsReading ? "reading" : needsShipFigure ? "ship" : null;
  const wanted = chosen ?? needed;
  const open = wanted && wanted !== "none" && available[wanted] ? wanted : null;
  const OpenForm = open && FORMS[open].Form;

  return (
    <section className="bg-white rounded-xl border border-border p-4 sm:p-5" aria-label="Record">
      <h2 className="font-semibold text-foreground mb-4">Record</h2>
      <div className="flex flex-wrap gap-2">
        {names.map((name) => {
          const { label, icon: Icon, iconColor } = FORMS[name];
          return (
            <Button
              key={name}
              variant={open === name ? "secondary" : "outline"}
              aria-expanded={open === name}
              onClick={() => setChosen(open === name ? "none" : name)}
            >
              <Icon className={`w-4 h-4 mr-2 ${iconColor}`} />
              {label}
            </Button>
          );
        })}
      </div>
      {OpenForm && (
        <div className="mt-4 p-4 bg-muted/40 rounded-lg">
          <OpenForm key={transfer.status} transfer={transfer} onSaved={() => setChosen(null)} />
        </div>
      )}
    </section>
  );
}

function FlowRateForm({ transfer, onSaved }: FormProps) {
  const [value, setValue] = useState("");
  const save = useSave(() => api.recordFlowRate(transfer.id, Number(value)), onSaved);
  return (
    <form onSubmit={submit(() => save.mutate(undefined))} className="space-y-3">
      <Field label="Flow rate (m³/h)" className="max-w-xs">
        <Input type="number" step="any" min="0" value={value} onChange={(e) => setValue(e.target.value)} required />
      </Field>
      <Button disabled={save.isPending}>Save</Button>
      <FormError error={save.error} />
    </form>
  );
}

function ReadingForm({ transfer, onSaved }: FormProps) {
  const tanks = useTanks();
  const facts = factsFrom(transfer);
  const codes = transferTankCodes(facts);
  const types = openReadingTypes(facts);
  const [code, setCode] = useState(codes[0]);
  const [type, setType] = useState(types[0]);
  const [level, setLevel] = useState("");
  const [temperature, setTemperature] = useState("");

  const tank = tanks.data?.find((entry) => entry.code === code);
  const save = useSave(
    () =>
      api.recordUllage(transfer.id, {
        tankId: tank!.id,
        readingType: type,
        value: Number(level),
        temperature: temperature === "" ? null : Number(temperature),
      }),
    onSaved
  );

  const opening = lastReading(facts, code, "opening");
  const filling = facts.destType === "tank" && facts.destId === code;
  const expected = opening && opening.valueM3 + (filling ? 1 : -1) * transfer.plannedVolume;
  const hint =
    type === "opening" || !opening
      ? tank && `Level on record: ${formatNumber(tank.currentLevelM3)} m³.`
      : `The opening level was ${formatNumber(opening.valueM3)} m³. With all ${formatNumber(transfer.plannedVolume)} m³ moved it would be ${formatNumber(expected!)} m³.`;

  return (
    <form onSubmit={submit(() => save.mutate(undefined))} className="space-y-3">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Field label="Tank">
          <Select value={code} onChange={(e) => setCode(e.target.value)}>
            {codes.map((entry) => (
              <option key={entry}>{entry}</option>
            ))}
          </Select>
        </Field>
        <Field label="Reading">
          <Select value={type} onChange={(e) => setType(e.target.value)}>
            {types.map((entry) => (
              <option key={entry} value={entry}>
                {entry[0].toUpperCase() + entry.slice(1)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Level (m³)">
          <Input type="number" step="any" min="0" value={level} onChange={(e) => setLevel(e.target.value)} required />
        </Field>
        <Field label="Temperature (°C)">
          <Input
            type="number"
            step="any"
            value={temperature}
            onChange={(e) => setTemperature(e.target.value)}
            required={type === "closing"}
          />
        </Field>
      </div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      <Button disabled={save.isPending || !tank}>Save</Button>
      <FormError error={save.error ?? tanks.error} />
    </form>
  );
}

function ShipFigureForm({ transfer, onSaved }: FormProps) {
  const [value, setValue] = useState("");
  const save = useSave(() => api.recordShipFigure(transfer.id, { volume: Number(value) }), onSaved);
  return (
    <form onSubmit={submit(() => save.mutate(undefined))} className="space-y-3">
      <Field
        label="Volume the ship reports (m³)"
        hint={`Total since the start. The bill of lading says ${formatNumber(transfer.plannedVolume)} m³.`}
        className="max-w-xs"
      >
        <Input type="number" step="any" min="0" value={value} onChange={(e) => setValue(e.target.value)} required />
      </Field>
      <Button disabled={save.isPending}>Save</Button>
      <FormError error={save.error} />
    </form>
  );
}

function MessageForm({ transfer, onSaved }: FormProps) {
  const [direction, setDirection] = useState("ship to shore");
  const [channel, setChannel] = useState("VHF");
  const [message, setMessage] = useState("");
  const save = useSave(
    () => api.addCommunication(transfer.id, { message: `${channel}, ${direction}: ${message}` }),
    onSaved
  );
  return (
    <form onSubmit={submit(() => save.mutate(undefined))} className="space-y-3">
      <div className="grid grid-cols-2 gap-3 max-w-md">
        <Field label="Direction">
          <Select value={direction} onChange={(e) => setDirection(e.target.value)}>
            <option value="ship to shore">Ship → Shore</option>
            <option value="shore to ship">Shore → Ship</option>
          </Select>
        </Field>
        <Field label="Channel">
          <Select value={channel} onChange={(e) => setChannel(e.target.value)}>
            <option value="VHF">VHF radio</option>
            <option>Phone</option>
            <option>Email</option>
            <option>In person</option>
          </Select>
        </Field>
      </div>
      <Field label="Message">
        <Input value={message} onChange={(e) => setMessage(e.target.value)} required />
      </Field>
      <Button disabled={save.isPending}>Save</Button>
      <FormError error={save.error} />
    </form>
  );
}

function submit(save: () => void) {
  return (event: React.FormEvent) => {
    event.preventDefault();
    save();
  };
}
