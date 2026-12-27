/**
 * The rules a transfer has to follow, with no database or screen code in them.
 *
 * This file exists twice, word for word:
 *   apps/api/src/lib/transferRules.ts  used by the server
 *   apps/web/src/lib/transferRules.ts  used by the pages and the in-browser demo
 *
 * The web app is deployed on its own and cannot import from the workspace, so
 * change both copies together. `npm test` in apps/api fails if they differ.
 */

export type TransferStatus =
  | "PLANNED"
  | "AWAITING_CHECKLIST"
  | "READY"
  | "IN_PROGRESS"
  | "PAUSED"
  | "COMPLETING"
  | "PENDING_CLOSURE"
  | "COMPLETED"
  | "TERMINATED";

export const VALID_TRANSITIONS: Record<TransferStatus, TransferStatus[]> = {
  PLANNED: ["AWAITING_CHECKLIST"],
  AWAITING_CHECKLIST: ["READY"],
  READY: ["IN_PROGRESS"],
  IN_PROGRESS: ["PAUSED", "COMPLETING"],
  PAUSED: ["IN_PROGRESS", "TERMINATED"],
  COMPLETING: ["PENDING_CLOSURE"],
  PENDING_CLOSURE: ["COMPLETED"],
  COMPLETED: [],
  TERMINATED: [],
};

export type Role =
  | "ADMIN"
  | "TERMINAL_MANAGER"
  | "OPERATIONS_MANAGER"
  | "PLANNER"
  | "FIELD_OPERATOR"
  | "VIEWER";

/** Changes the terminal itself: its tanks, berths, pipelines, pumps and valves. */
export const CAN_MANAGE: Role[] = ["ADMIN", "TERMINAL_MANAGER"];
export const CAN_PLAN: Role[] = ["ADMIN", "TERMINAL_MANAGER", "PLANNER"];
export const CAN_SUPERVISE: Role[] = ["ADMIN", "TERMINAL_MANAGER", "OPERATIONS_MANAGER"];
export const CAN_OPERATE: Role[] = [...CAN_SUPERVISE, "FIELD_OPERATOR"];
/** Everyone but viewers, who only read. */
export const CAN_WRITE: Role[] = [...CAN_OPERATE, "PLANNER"];

/** Resuming a stopped transfer and closing one take a supervisor. */
export function rolesForMove(from: string, to: string): Role[] {
  return to === "COMPLETED" || (from === "PAUSED" && to === "IN_PROGRESS") ? CAN_SUPERVISE : CAN_OPERATE;
}

/** Resuming a stopped transfer and ending one for good go on record with a reason. */
export function reasonProblem(from: string, to: string, reason: string | null): string | null {
  if (reason) return null;
  if (from === "PAUSED" && to === "IN_PROGRESS") return "Give a reason for resuming the transfer.";
  if (to === "TERMINATED") return "Give a reason for terminating the transfer.";
  return null;
}

/** What a change of status does to the parcel, the tanks on either end and the ship's visit. */
export const STATUS_EFFECTS: Partial<
  Record<
    TransferStatus,
    { parcel: "TRANSFERRING" | "COMPLETED" | "NOMINATED"; tanks: "IN_USE" | "AVAILABLE"; vesselCall?: "OPERATIONS" }
  >
> = {
  IN_PROGRESS: { parcel: "TRANSFERRING", tanks: "IN_USE", vesselCall: "OPERATIONS" },
  COMPLETED: { parcel: "COMPLETED", tanks: "AVAILABLE" },
  // Stopped for good with cargo left to move, so the parcel has to be planned again.
  TERMINATED: { parcel: "NOMINATED", tanks: "AVAILABLE" },
};

/** A ship is on one end, so a ship/shore checklist and a ship figure apply. */
export function involvesShip(transferType: string): boolean {
  return transferType === "SHIP_TO_TANK" || transferType === "TANK_TO_SHIP";
}

/** Closed and terminated transfers are a finished record. */
export function isLocked(status: string): boolean {
  return status === "COMPLETED" || status === "TERMINATED";
}

export const LOCKED_MESSAGE = "This transfer is finished, so its record can no longer be changed.";

export function statusWords(status: string): string {
  return status.replace(/_/g, " ").toLowerCase();
}

export function formatNumber(value: number, decimals = 2): string {
  return value.toLocaleString("en-US", { maximumFractionDigits: decimals });
}

function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

// ─── What the rules need to know about a transfer ──────────────────────

type Timestamp = Date | string;

export interface ChecklistLike {
  terminalSignedAt?: Timestamp | null;
  vesselSignedAt?: Timestamp | null;
  items: { status: string }[];
}

export interface TankReading {
  tankCode: string | null;
  readingType: string;
  valueM3: number;
  temperatureC: number | null;
  timestamp: Timestamp;
}

export interface TransferFacts {
  type: string;
  status: string;
  sourceType: string;
  sourceId: string;
  destType: string;
  destId: string;
  plannedVolume: number;
  checklist: ChecklistLike | null;
  readings: TankReading[];
  shipVolumeM3: number | null;
  /** True when the ship reported after pumping finished, so the figure covers the whole cargo. */
  shipFigureIsFinal: boolean;
  /** The gap someone has explained. A later figure that changes the gap needs a new explanation. */
  explainedPct: number | null;
}

/** A transfer as the API returns it, with its related records included. */
export interface TransferRecordLike {
  type: string;
  status: string;
  sourceType: string;
  sourceId: string;
  destType: string;
  destId: string;
  plannedVolume: number;
  endTime?: Timestamp | null;
  isgottChecklist?: ChecklistLike | null;
  ullageReadings?: {
    tank?: { code: string } | null;
    readingType: string;
    valueM3: number;
    temperatureC?: number | null;
    timestamp: Timestamp;
  }[];
  shipFigures?: { volumeM3: number; timestamp: Timestamp }[];
  variance?: { variancePct: number; explanation?: string | null } | null;
}

function newest<T extends { timestamp: Timestamp }>(records: T[]): T | null {
  return records.reduce<T | null>(
    (latest, record) =>
      !latest || new Date(record.timestamp).getTime() >= new Date(latest.timestamp).getTime() ? record : latest,
    null
  );
}

export function factsFrom(transfer: TransferRecordLike): TransferFacts {
  const shipFigure = newest(transfer.shipFigures ?? []);
  return {
    type: transfer.type,
    status: transfer.status,
    sourceType: transfer.sourceType,
    sourceId: transfer.sourceId,
    destType: transfer.destType,
    destId: transfer.destId,
    plannedVolume: transfer.plannedVolume,
    checklist: transfer.isgottChecklist ?? null,
    readings: (transfer.ullageReadings ?? []).map((reading) => ({
      tankCode: reading.tank?.code ?? null,
      readingType: reading.readingType,
      valueM3: reading.valueM3,
      temperatureC: reading.temperatureC ?? null,
      timestamp: reading.timestamp,
    })),
    shipVolumeM3: shipFigure?.volumeM3 ?? null,
    shipFigureIsFinal:
      shipFigure !== null &&
      (!transfer.endTime || new Date(shipFigure.timestamp).getTime() >= new Date(transfer.endTime).getTime()),
    explainedPct: transfer.variance?.explanation?.trim() ? transfer.variance.variancePct : null,
  };
}

// ─── Planning ──────────────────────────────────────────────────────────

export interface TankLike {
  code: string;
  capacityM3: number;
  currentLevelM3: number;
  compatibleProducts: { product: { id: string } }[];
}

/** Product cannot be moved from a tank into the same tank. */
export function sameTankProblem(transfer: Pick<TransferFacts, "sourceType" | "sourceId" | "destType" | "destId">): string | null {
  const [first, second] = transferTankCodes(transfer);
  return second !== undefined && first === second ? "Choose two different tanks." : null;
}

/** Why a tank cannot take part in a planned transfer, or null when it can. */
export function tankProblem(
  tank: TankLike,
  role: "receiving" | "delivering",
  volume: number,
  product?: { id: string; name: string } | null
): string | null {
  if (product && !tank.compatibleProducts.some((entry) => entry.product.id === product.id)) {
    return `${tank.code} is not approved for ${product.name}.`;
  }
  const available = role === "receiving" ? tank.capacityM3 - tank.currentLevelM3 : tank.currentLevelM3;
  if (available >= volume) return null;
  return role === "receiving"
    ? `${tank.code} has room for ${formatNumber(available)} m³, less than the ${formatNumber(volume)} m³ planned.`
    : `${tank.code} holds ${formatNumber(available)} m³, less than the ${formatNumber(volume)} m³ planned.`;
}

// ─── Ship/shore safety checklist ───────────────────────────────────────

/** A subset of the ISGOTT 7th Edition checks. A: ship and shore together. B: terminal only. */
const CHECKLIST_TEXT: Record<"A" | "B", string[]> = {
  A: [
    "Ship is securely moored",
    "Emergency towing-off pennants are correctly rigged and clearly visible",
    "Ship/shore communication system is operative and tested",
    "Oil spill containment equipment is in place",
    "Cargo hoses/arms are in good condition and properly connected",
    "Emergency shutdown procedure is understood and agreed",
    "Cargo transfer rate and maximum pressure are agreed",
    "Vapour return system is connected and tested (if applicable)",
    "Fire-fighting equipment is positioned and ready for immediate use",
    "Scuppers are effectively plugged",
    "Smoking regulations are understood and being enforced",
    "Naked light regulations are understood and being enforced",
    "Shore-to-ship gangway is safe and in good condition",
    "All cargo tank lids closed except those in use",
    "Drip trays under manifold connections are in position",
  ],
  B: [
    "Pipeline system has been checked and is correctly set for the transfer",
    "All valves in the transfer route verified open/closed as required",
    "Receiving tank level is within safe limits for the planned transfer",
    "Tank farm fire protection systems are operational",
    "Emergency response team is on standby",
    "All shore electrical equipment in the hazardous zone is certified",
    "Environmental monitoring is in place",
    "Product Material Safety Data Sheet available at the control room",
  ],
};

export const CHECKLIST_ITEMS = (["A", "B"] as const).flatMap((section) =>
  CHECKLIST_TEXT[section].map((description, index) => ({ section, itemNumber: index + 1, description }))
);

export const CHECKLIST_ANSWERS = ["COMPLIANT", "NON_COMPLIANT", "NOT_APPLICABLE"];

export type SigningParty = "terminal" | "vessel";

export function checklistAnswerProblem(status: unknown, comment: unknown): string | null {
  if (typeof status !== "string" || !CHECKLIST_ANSWERS.includes(status)) {
    return "Answer with yes, no or not applicable.";
  }
  if (status === "NON_COMPLIANT" && !(typeof comment === "string" && comment.trim())) {
    return "Say why this item is not compliant.";
  }
  return null;
}

export function isSigned(checklist: ChecklistLike): boolean {
  return Boolean(checklist.terminalSignedAt || checklist.vesselSignedAt);
}

export function unansweredItems(checklist: ChecklistLike): number {
  return checklist.items.filter((item) => item.status === "PENDING").length;
}

/** Why the checklist does not yet allow pumping, or null when it does. */
export function checklistBlocker(facts: Pick<TransferFacts, "type" | "checklist">): string | null {
  if (!involvesShip(facts.type)) return null;
  const { checklist } = facts;
  if (!checklist) return "The ISGOTT ship/shore checklist has not been started.";
  const open = unansweredItems(checklist);
  if (open > 0) return `The ISGOTT checklist still has ${open} unanswered item${open === 1 ? "" : "s"}.`;
  if (!checklist.terminalSignedAt) return "The terminal has not signed the ISGOTT checklist.";
  if (!checklist.vesselSignedAt) return "The vessel has not signed the ISGOTT checklist.";
  return null;
}

// ─── Tank readings and the shore figure ────────────────────────────────

export const READING_TYPES = ["opening", "current", "closing"];

/** Tanks on either end of the transfer. */
export function transferTankCodes(transfer: Pick<TransferFacts, "sourceType" | "sourceId" | "destType" | "destId">): string[] {
  const codes: string[] = [];
  if (transfer.sourceType === "tank") codes.push(transfer.sourceId);
  if (transfer.destType === "tank") codes.push(transfer.destId);
  return codes;
}

export function lastReading(facts: TransferFacts, tankCode: string, readingType: string): TankReading | null {
  return newest(facts.readings.filter((r) => r.tankCode === tankCode && r.readingType === readingType));
}

const READING_STAGES: Record<string, string[]> = {
  opening: ["READY"],
  current: ["IN_PROGRESS", "PAUSED"],
  closing: ["COMPLETING", "PENDING_CLOSURE"],
};

function tanksWithoutOpening(facts: TransferFacts): string[] {
  return transferTankCodes(facts).filter((code) => !lastReading(facts, code, "opening"));
}

/** Which readings can be taken at this stage. A forgotten opening reading can still be added. */
export function openReadingTypes(facts: TransferFacts): string[] {
  if (transferTankCodes(facts).length === 0) return [];
  const canCatchUp = ["IN_PROGRESS", "PAUSED", "COMPLETING"].includes(facts.status);
  return READING_TYPES.filter(
    (type) =>
      READING_STAGES[type].includes(facts.status) ||
      (type === "opening" && canCatchUp && tanksWithoutOpening(facts).length > 0)
  );
}

/** The ship can report a figure from the moment pumping starts until the transfer is closed. */
export function canRecordShipFigure(facts: Pick<TransferFacts, "type" | "status">): boolean {
  return involvesShip(facts.type) && ["IN_PROGRESS", "PAUSED", "COMPLETING", "PENDING_CLOSURE"].includes(facts.status);
}

export interface ShoreFigure {
  volumeM3: number;
  temperatureC: number | null;
  /** True once a closing reading exists, so the figure will not move again. */
  final: boolean;
}

/**
 * What the shore side measured: the change in tank level since the opening
 * reading. A receiving tank fills up and a delivering tank goes down, so the
 * subtraction is turned around for the second case. The receiving tank counts
 * when there is a tank on both ends.
 */
export function shoreFigure(facts: TransferFacts): ShoreFigure | null {
  const receiving = facts.destType === "tank";
  const tankCode = receiving ? facts.destId : facts.sourceType === "tank" ? facts.sourceId : null;
  if (!tankCode) return null;

  const opening = lastReading(facts, tankCode, "opening");
  const closing = lastReading(facts, tankCode, "closing");
  const latest = closing ?? lastReading(facts, tankCode, "current");
  if (!opening || !latest) return null;

  const change = receiving ? latest.valueM3 - opening.valueM3 : opening.valueM3 - latest.valueM3;
  return { volumeM3: round(change, 2), temperatureC: latest.temperatureC, final: closing !== null };
}

export interface ReadingInput {
  readingType: unknown;
  value: unknown;
  temperature?: unknown;
}

/** Why a tank reading cannot be accepted, or null when it can. */
export function readingProblem(
  facts: TransferFacts,
  tank: { code: string; capacityM3: number },
  input: ReadingInput
): string | null {
  const { readingType, value, temperature } = input;
  if (typeof readingType !== "string" || !READING_TYPES.includes(readingType)) {
    return "Choose an opening, current or closing reading.";
  }
  if (isLocked(facts.status)) return LOCKED_MESSAGE;
  if (!openReadingTypes(facts).includes(readingType)) {
    return `The ${readingType} reading cannot be recorded while the transfer is ${statusWords(facts.status)}.`;
  }
  if (!transferTankCodes(facts).includes(tank.code)) return `${tank.code} is not part of this transfer.`;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return "Enter the tank level in m³.";
  if (value > tank.capacityM3) return `${tank.code} holds at most ${formatNumber(tank.capacityM3)} m³.`;
  if (temperature != null && (typeof temperature !== "number" || !Number.isFinite(temperature))) {
    return "Enter the temperature in °C.";
  }
  if (readingType === "opening") return null;

  const opening = lastReading(facts, tank.code, "opening");
  if (!opening) return `Record the opening reading for ${tank.code} first.`;
  const filling = facts.destType === "tank" && facts.destId === tank.code;
  if (filling && value < opening.valueM3) {
    return `${tank.code} is receiving, so its level cannot be below the opening reading of ${formatNumber(opening.valueM3)} m³.`;
  }
  if (!filling && value > opening.valueM3) {
    return `${tank.code} is delivering, so its level cannot be above the opening reading of ${formatNumber(opening.valueM3)} m³.`;
  }
  if (readingType === "closing" && temperature == null) return "A closing reading needs the tank temperature.";
  return null;
}

export function positiveNumberProblem(value: unknown, what: string): string | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? null : `Enter ${what} above zero.`;
}

// ─── Reconciliation and closing ────────────────────────────────────────

export const WARNING_PCT = 0.3;
export const TOLERANCE_PCT = 0.5;

export const VARIANCE_CATEGORIES = [
  "METER_FAULT",
  "DENSITY_DIFFERENCE",
  "TEMPERATURE_CORRECTION",
  "SAMPLING_DISCREPANCY",
  "VESSEL_ERROR",
  "OTHER",
];

export interface Comparison {
  label: string;
  differenceM3: number;
  differencePct: number;
  withinTolerance: boolean;
}

export interface Reconciliation {
  bolVolume: number;
  shoreReceived: number | null;
  shipDischarged: number | null;
  comparisons: Comparison[];
  /** The widest gap decides the status. */
  worst: Comparison | null;
  status: "normal" | "warning" | "critical";
}

/**
 * Compares the bill of lading, the shore figure and the ship figure in pairs.
 * The planned volume stands in for the bill of lading, and only counts once the
 * whole cargo has moved: halfway through, everything is short of it.
 */
export function reconcile(facts: TransferFacts): Reconciliation {
  const shore = shoreFigure(facts);
  const ship = facts.shipVolumeM3;
  const planned = involvesShip(facts.type) ? "bill of lading" : "planned";

  const pairs: [string, number | null, number | null][] = [["Shore vs ship", shore?.volumeM3 ?? null, ship]];
  if (shore?.final) {
    pairs.push([`Shore vs ${planned}`, shore.volumeM3, facts.plannedVolume]);
    pairs.push([`Ship vs ${planned}`, ship, facts.plannedVolume]);
  }

  const comparisons = pairs.flatMap(([label, measured, reference]) => {
    if (measured === null || !reference) return [];
    const difference = measured - reference;
    const differencePct = round((difference / reference) * 100, 3);
    return [
      { label, differenceM3: round(difference, 2), differencePct, withinTolerance: Math.abs(differencePct) <= TOLERANCE_PCT },
    ];
  });

  const worst = comparisons.reduce<Comparison | null>(
    (widest, next) => (!widest || Math.abs(next.differencePct) > Math.abs(widest.differencePct) ? next : widest),
    null
  );
  const gap = Math.abs(worst?.differencePct ?? 0);

  return {
    bolVolume: facts.plannedVolume,
    shoreReceived: shore?.volumeM3 ?? null,
    shipDischarged: ship,
    comparisons,
    worst,
    status: gap > TOLERANCE_PCT ? "critical" : gap > WARNING_PCT ? "warning" : "normal",
  };
}

/** Why the figures are not final yet, or null when they are. */
export function finalFiguresBlocker(facts: TransferFacts): string | null {
  if (transferTankCodes(facts).length > 0 && !shoreFigure(facts)?.final) {
    return "Record the closing tank reading first.";
  }
  if (involvesShip(facts.type) && !facts.shipFigureIsFinal) return "Record the ship's final figure first.";
  return null;
}

/** Why the transfer cannot be closed yet, or null when it can. */
export function closureBlocker(facts: TransferFacts): string | null {
  const missing = finalFiguresBlocker(facts);
  if (missing) return missing;
  const { worst } = reconcile(facts);
  if (worst && !worst.withinTolerance && facts.explainedPct !== worst.differencePct) {
    return `${worst.label} differs by ${worst.differencePct}%, outside the ±${TOLERANCE_PCT}% tolerance. Explain the difference before closing.`;
  }
  return null;
}

/** Why the transfer cannot move to `next` yet, or null when it can. */
export function transitionBlocker(facts: TransferFacts, next: string): string | null {
  switch (next) {
    case "READY":
      return checklistBlocker(facts);
    case "IN_PROGRESS": {
      const [tankCode] = tanksWithoutOpening(facts);
      return checklistBlocker(facts) ?? (tankCode ? `Record the opening reading for ${tankCode} first.` : null);
    }
    case "PENDING_CLOSURE":
      return finalFiguresBlocker(facts);
    case "COMPLETED":
      return closureBlocker(facts);
    default:
      return null;
  }
}

// ─── Quantity certificate ──────────────────────────────────────────────

/**
 * Approximate volume expansion per °C, by product code. Enough to show the
 * correction to 15°C. Custody transfer needs the product's certified tables.
 */
export const EXPANSION_PER_C: Record<string, number> = {
  MEOH: 0.0012,
  ETOH: 0.0011,
  BNZ: 0.0012,
  XYL: 0.001,
  TOL: 0.0011,
  AAC: 0.0011,
};

/** What a certificate states, or why it cannot be made yet. */
export type CertificateResult =
  | { problem: string }
  | {
      problem: null;
      figures: { grossVolumeM3: number; netVolume15C: number; density: number; temperatureC: number };
    };

export function certificateFigures(
  facts: TransferFacts,
  product: { code: string; name: string; density: number | null } | null | undefined
): CertificateResult {
  if (facts.status !== "PENDING_CLOSURE" && facts.status !== "COMPLETED") {
    return { problem: "Submit the transfer for closure first, so the figures are final." };
  }
  const missing = finalFiguresBlocker(facts);
  if (missing) return { problem: missing };
  const shore = shoreFigure(facts);
  if (!shore || shore.temperatureC === null) return { problem: "The closing reading has no temperature." };
  const expansion = product ? EXPANSION_PER_C[product.code] : undefined;
  if (!product || expansion === undefined) {
    return { problem: `There is no 15°C correction factor for ${product?.name ?? "this product"} yet.` };
  }
  if (product.density === null) return { problem: `The density of ${product.name} is missing.` };
  return {
    problem: null,
    figures: {
      grossVolumeM3: shore.volumeM3,
      netVolume15C: round(shore.volumeM3 * (1 - expansion * (shore.temperatureC - 15)), 2),
      density: product.density,
      temperatureC: shore.temperatureC,
    },
  };
}

// ─── Wording of the event log ──────────────────────────────────────────

const capitalized = (words: string) => `${words[0].toUpperCase()}${words.slice(1)}`;

export const eventNote = {
  created: (type: string, volume: number, product?: string) =>
    `${capitalized(statusWords(type))}, ${formatNumber(volume)} m³${product ? ` of ${product}` : ""}`,
  flowRate: (value: number) => `Flow rate set to ${formatNumber(value)} m³/h`,
  reading: (readingType: string, tankCode: string, value: number, temperature?: number | null) =>
    `${capitalized(readingType)} reading, ${tankCode}: ${formatNumber(value)} m³` +
    (temperature != null ? ` at ${formatNumber(temperature)}°C` : ""),
  shipFigure: (value: number) => `Ship reports ${formatNumber(value)} m³`,
  checklistAnswered: () => `All ${CHECKLIST_ITEMS.length} items answered`,
  signed: (party: SigningParty, name: string) => `Signed for the ${party} by ${name}`,
  certificate: (netVolume: number) => `${formatNumber(netVolume)} m³ at 15°C`,
  pumpingFinished: () => "Pumping finished, closing figures due",
  explained: (explanation: string) => `Difference explained: ${explanation}`,
  closed: () => "Reconciled and closed",
};

interface MoveEvent {
  eventType:
    | "TRANSFER_STARTED"
    | "TRANSFER_RESUMED"
    | "TRANSFER_PAUSED"
    | "TRANSFER_COMPLETED"
    | "TRANSFER_TERMINATED";
  notes: string | null;
}

/** What the log says about a change of status, or null when it says nothing. */
export function moveEvent(from: string, to: string, reason: string | null): MoveEvent | null {
  switch (to) {
    case "IN_PROGRESS":
      return { eventType: from === "PAUSED" ? "TRANSFER_RESUMED" : "TRANSFER_STARTED", notes: reason };
    case "PAUSED":
      return { eventType: "TRANSFER_PAUSED", notes: reason };
    case "COMPLETING":
      return { eventType: "TRANSFER_COMPLETED", notes: eventNote.pumpingFinished() };
    case "COMPLETED":
      return { eventType: "TRANSFER_COMPLETED", notes: eventNote.closed() };
    case "TERMINATED":
      return { eventType: "TRANSFER_TERMINATED", notes: reason };
    default:
      return null;
  }
}
