import { ApiError } from "@/lib/apiError";
import { DEMO_TOKEN_PREFIX } from "@/lib/demoMode";
import {
  CAN_MANAGE,
  CAN_OPERATE,
  CAN_PLAN,
  CAN_SUPERVISE,
  CAN_WRITE,
  CHECKLIST_ITEMS,
  LOCKED_MESSAGE,
  STATUS_EFFECTS,
  VALID_TRANSITIONS,
  VARIANCE_CATEGORIES,
  canRecordShipFigure,
  certificateFigures,
  checklistAnswerProblem,
  closureBlocker,
  eventNote,
  factsFrom,
  isLocked,
  isSigned,
  positiveNumberProblem,
  readingProblem,
  reconcile,
  rolesForMove,
  shoreFigure,
  statusWords,
  tankProblem,
  transferTankCodes,
  transitionBlocker,
  unansweredItems,
  type Role,
  type SigningParty,
  type TransferStatus,
} from "@/lib/transferRules";
import type {
  ActivityEvent,
  Berth,
  BerthSummary,
  Certificate,
  Checklist,
  Communication,
  Page,
  Parcel,
  ParcelWithProduct,
  Pipeline,
  ProductSummary,
  Pump,
  TankDetail,
  TankRecommendation,
  TankSummary,
  Terminal,
  TerminalDetail,
  TerminalSummary,
  TimelineEvent,
  Transfer,
  TransferDetail,
  TransferSummary,
  User,
  UserRef,
  Valve,
  VesselCall,
  VesselCallDetail,
  VesselCallSummary,
} from "@/lib/types";
import { HOME_TERMINAL_ID, type DemoData, type DemoTank } from "./sampleData";
import { loadData, saveData } from "./store";

/**
 * Answers the requests of the pages from sample data in the browser, with the
 * same addresses, rules and messages as the server in apps/api. The rules
 * themselves live in transferRules.ts, which both sides use.
 */

interface DemoRequest {
  data: DemoData;
  user: User;
  /** The parts of the address that vary, in order. */
  ids: string[];
  query: URLSearchParams;
  body: Record<string, unknown>;
}

interface Route {
  method: string;
  path: string;
  /** Who may use it. Left out: anyone signed in. */
  roles?: Role[];
  answer: (request: DemoRequest) => unknown;
}

export async function answerDemoRequest(
  method: string,
  endpoint: string,
  body: unknown,
  token: string | null
): Promise<unknown> {
  const [path, search = ""] = endpoint.split("?");
  const data = loadData();

  if (path === "/auth/users") return data.users;
  if (path === "/auth/login") return signIn(data, body as { userId?: string });

  const user = data.users.find((entry) => `${DEMO_TOKEN_PREFIX}${entry.id}` === token);
  if (!user) throw new ApiError(401, "Invalid or expired token");

  for (const route of ROUTES) {
    const match = route.method === method && matchPath(route.path, path);
    if (!match) continue;
    if (route.roles) requireRole(user, route.roles);
    const answer = route.answer({
      data,
      user,
      ids: match,
      query: new URLSearchParams(search),
      body: (body ?? {}) as Record<string, unknown>,
    });
    if (method !== "GET") saveData(data);
    return answer;
  }
  throw new ApiError(404, "This part of CTOS is not in the demo.");
}

function matchPath(pattern: string, path: string): string[] | null {
  const wanted = pattern.split("/");
  const given = path.split("/");
  if (wanted.length !== given.length) return null;
  const ids: string[] = [];
  for (let i = 0; i < wanted.length; i++) {
    if (wanted[i] === ":id") ids.push(decodeURIComponent(given[i]));
    else if (wanted[i] !== given[i]) return null;
  }
  return ids;
}

function signIn(data: DemoData, body: { userId?: string }) {
  const user = data.users.find((entry) => entry.id === body?.userId);
  if (!user) throw new ApiError(404, "User not found");
  return { token: `${DEMO_TOKEN_PREFIX}${user.id}`, user };
}

function requireRole(user: User, roles: Role[]) {
  if (!roles.includes(user.role)) {
    throw new ApiError(403, `Access denied. Required roles: ${roles.join(", ")}`);
  }
}

/** Refuses the request when a rule gave a reason to. */
function refuseIf(problem: string | null | undefined | false, status = 400) {
  if (problem) throw new ApiError(status, problem);
}

function find<T extends { id: string }>(list: T[], id: unknown, what: string): T {
  const record = list.find((entry) => entry.id === id);
  if (!record) throw new ApiError(404, `${what} not found`);
  return record;
}

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const now = () => new Date().toISOString();
const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
const newestFirst = (a: { timestamp: string }, b: { timestamp: string }) => b.timestamp.localeCompare(a.timestamp);

/** The demo's users all work at the same terminal and only see what is there. */
const isAtHome = (asset: { terminalId: string }) => asset.terminalId === HOME_TERMINAL_ID;

// ─── Joining records together ──────────────────────────────────────────

function userRef(data: DemoData, id: string | null): UserRef | null {
  const user = data.users.find((entry) => entry.id === id);
  return user ? { id: user.id, name: user.name, role: user.role } : null;
}

function withProduct(data: DemoData, parcel: Parcel): ParcelWithProduct {
  return { ...parcel, product: find(data.products, parcel.productId, "Product") };
}

function vesselSummary(data: DemoData, call: VesselCall): VesselCallSummary {
  return {
    ...call,
    berth: data.berths.find((berth) => berth.id === call.berthId) ?? null,
    parcels: data.parcels.filter((parcel) => parcel.vesselCallId === call.id).map((parcel) => withProduct(data, parcel)),
  };
}

function vesselDetail(data: DemoData, call: VesselCall): VesselCallDetail {
  const summary = vesselSummary(data, call);
  return {
    ...summary,
    parcels: summary.parcels.map((parcel) => ({
      ...parcel,
      transferRecords: data.transfers.filter((transfer) => transfer.parcelId === parcel.id),
    })),
  };
}

function tankSummary(data: DemoData, { productIds, ...tank }: DemoTank): TankSummary {
  return {
    ...tank,
    compatibleProducts: productIds.map((id) => ({ product: find(data.products, id, "Product") })),
    fillPercentage: Math.round((tank.currentLevelM3 / tank.capacityM3) * 100),
    availableCapacity: tank.capacityM3 - tank.currentLevelM3,
  };
}

function transferSummary(data: DemoData, transfer: Transfer): TransferSummary {
  const parcel = data.parcels.find((entry) => entry.id === transfer.parcelId);
  return {
    ...transfer,
    parcel: parcel
      ? { ...withProduct(data, parcel), vesselCall: find(data.vesselCalls, parcel.vesselCallId, "Vessel call") }
      : null,
  };
}

function terminalDetail(data: DemoData, terminal: Terminal): TerminalDetail {
  const here = <T extends { terminalId: string; code: string }>(assets: T[]) =>
    assets.filter((asset) => asset.terminalId === terminal.id).sort((a, b) => a.code.localeCompare(b.code));
  const assets = {
    tanks: here(data.tanks),
    berths: here(data.berths),
    pipelines: here(data.pipelines),
    pumps: here(data.pumps),
    valves: here(data.valves),
  };
  return {
    ...terminal,
    ...assets,
    _count: {
      tanks: assets.tanks.length,
      berths: assets.berths.length,
      pipelines: assets.pipelines.length,
      pumps: assets.pumps.length,
      valves: assets.valves.length,
    },
  };
}

function timeline(data: DemoData, transferId: string): TimelineEvent[] {
  return data.events
    .filter((event) => event.transferId === transferId)
    .map((event) => ({ ...event, user: userRef(data, event.userId) }))
    .reverse() // Added in order, so this keeps two events of the same moment the right way round.
    .sort(newestFirst);
}

function transferDetail(data: DemoData, transfer: Transfer): TransferDetail {
  const mine = (entry: { transferId: string }) => entry.transferId === transfer.id;
  const { parcel } = transferSummary(data, transfer);
  return {
    ...transfer,
    parcel: parcel && {
      ...parcel,
      vesselCall: {
        ...parcel.vesselCall,
        berth: data.berths.find((berth) => berth.id === parcel.vesselCall.berthId) ?? null,
      },
    },
    events: timeline(data, transfer.id),
    ullageReadings: data.ullageReadings
      .filter(mine)
      .map((reading) => ({ ...reading, tank: { code: find(data.tanks, reading.tankId, "Tank").code } }))
      .sort(newestFirst),
    shipFigures: data.shipFigures.filter(mine).sort(newestFirst),
    isgottChecklist: data.checklists.find(mine) ?? null,
    certificate: data.certificates.find(mine) ?? null,
    variance: data.variances.find(mine) ?? null,
    communications: data.communications.filter(mine).map((entry) => withUser(data, entry)),
  };
}

function withUser(data: DemoData, entry: Communication): Communication & { user: UserRef } {
  return { ...entry, user: userRef(data, entry.userId)! };
}

/** Field operators only see transfers they have worked on. */
function visibleTransfers(data: DemoData, user: User): Transfer[] {
  if (user.role !== "FIELD_OPERATOR") return data.transfers;
  return data.transfers.filter((transfer) =>
    data.events.some((event) => event.transferId === transfer.id && event.userId === user.id)
  );
}

function page<T>(list: T[], query: URLSearchParams): Page<T> {
  const number = Number(query.get("page") ?? 1);
  const limit = Number(query.get("limit") ?? 25);
  return { data: list.slice((number - 1) * limit, number * limit), total: list.length, page: number, limit };
}

// ─── Changing a transfer ───────────────────────────────────────────────

function logEvent(data: DemoData, transferId: string, eventType: string, userId: string, notes: string | null = null) {
  data.events.push({ id: newId(), transferId, eventType, timestamp: now(), userId, notes });
}

function factsOf(data: DemoData, transfer: Transfer) {
  return factsFrom(transferDetail(data, transfer));
}

function applyStatus(data: DemoData, transfer: Transfer, status: TransferStatus) {
  transfer.status = status;
  if (status === "IN_PROGRESS") transfer.startTime ??= now();
  else transfer.flowRateM3h = 0;
  if (["COMPLETING", "COMPLETED", "TERMINATED"].includes(status)) transfer.endTime ??= now();

  const effects = STATUS_EFFECTS[status];
  if (!effects) return;
  for (const code of transferTankCodes(transfer)) {
    const tank = data.tanks.find((entry) => entry.code === code);
    if (tank) tank.status = effects.tanks;
  }
  const parcel = data.parcels.find((entry) => entry.id === transfer.parcelId);
  if (!parcel) return;
  parcel.status = effects.parcel;
  if (effects.parcel === "NOMINATED") parcel.allocatedTankId = null;
  const call = data.vesselCalls.find((entry) => entry.id === parcel.vesselCallId);
  if (call && effects.vesselCall) call.status = effects.vesselCall;
}

/** A certificate nobody has signed yet follows the readings it is made from. */
function refreshCertificate(data: DemoData, transfer: Transfer) {
  const certificate = data.certificates.find((entry) => entry.transferId === transfer.id);
  if (!certificate) return;
  const result = certificateFigures(factsOf(data, transfer), transferSummary(data, transfer).parcel?.product);
  if (result.problem === null) Object.assign(certificate, result.figures);
}

function refuseIfCertified(data: DemoData, transfer: Transfer) {
  const certificate = data.certificates.find((entry) => entry.transferId === transfer.id);
  refuseIf(
    (certificate?.terminalSignatory || certificate?.vesselSignatory) &&
      "The quantity certificate is signed, so the figures can no longer change.",
    409
  );
}

/** The terminal signs as the person logged in, the vessel's officer gives a name. */
function signature(user: User, body: Record<string, unknown>): { party: SigningParty; name: string } {
  if (body.party === "terminal") return { party: "terminal", name: user.name };
  if (body.party !== "vessel") throw new ApiError(400, "Choose who is signing: the terminal or the vessel.");
  const name = text(body.name);
  if (!name) throw new ApiError(400, "Enter the name of the ship's officer.");
  return { party: "vessel", name };
}

// ─── Changing a terminal ───────────────────────────────────────────────

function terminalFields(body: Record<string, unknown>) {
  const name = text(body.name);
  const code = text(body.code);
  if (!name || !code) throw new ApiError(400, "Enter a name and a code.");
  return { name, code };
}

/** The name, code and terminal every piece of equipment has. A code is used once per terminal. */
function newAsset(data: DemoData, list: { code: string; terminalId: string }[], request: DemoRequest) {
  const terminal = find(data.terminals, request.ids[0], "Terminal");
  const fields = terminalFields(request.body);
  const isTaken = list.some((asset) => asset.terminalId === terminal.id && asset.code === fields.code);
  refuseIf(isTaken && `${fields.code} is already used at this terminal.`, 409);
  return { id: newId(), terminalId: terminal.id, ...fields };
}

function positive(value: unknown, what: string): number {
  refuseIf(positiveNumberProblem(value, what));
  return value as number;
}

// ─── The requests ──────────────────────────────────────────────────────

const ROUTES: Route[] = [
  // Ships and parcels
  {
    method: "GET",
    path: "/vessel-calls",
    answer: ({ data, query }) => {
      const status = query.get("status");
      const calls = data.vesselCalls
        .filter((call) => !status || call.status === status)
        .sort((a, b) => b.eta.localeCompare(a.eta))
        .map((call) => vesselSummary(data, call));
      return page(calls, query);
    },
  },
  {
    method: "POST",
    path: "/vessel-calls",
    roles: CAN_PLAN,
    answer: ({ data, body }) => {
      const vesselName = text(body.vesselName);
      const eta = new Date(String(body.eta));
      refuseIf(!vesselName && "Enter the vessel name.");
      refuseIf(Number.isNaN(eta.getTime()) && "Enter the expected arrival time.");
      const berthId = text(body.berthId);
      const conflicting = data.vesselCalls.find(
        (call) =>
          berthId !== null &&
          call.berthId === berthId &&
          ["SCHEDULED", "ARRIVED", "BERTHED", "OPERATIONS"].includes(call.status) &&
          Math.abs(new Date(call.eta).getTime() - eta.getTime()) <= 24 * 60 * 60 * 1000
      );
      refuseIf(
        conflicting &&
          `Berth conflict: ${conflicting.vesselName} is scheduled at this berth around the same time`,
        409
      );
      const call: VesselCall = {
        id: newId(),
        vesselName: vesselName!,
        imoNumber: text(body.imoNumber),
        eta: eta.toISOString(),
        ata: null,
        atd: null,
        agent: text(body.agent),
        status: "SCHEDULED",
        berthId,
        notes: text(body.notes),
        createdAt: now(),
      };
      data.vesselCalls.push(call);
      return vesselSummary(data, call);
    },
  },
  {
    method: "GET",
    path: "/vessel-calls/:id",
    answer: ({ data, ids }) => vesselDetail(data, find(data.vesselCalls, ids[0], "Vessel call")),
  },
  {
    method: "PUT",
    path: "/vessel-calls/:id",
    roles: CAN_PLAN,
    answer: ({ data, ids, body }) => {
      const call = find(data.vesselCalls, ids[0], "Vessel call");
      if (body.status) call.status = body.status as VesselCall["status"];
      if (body.berthId) call.berthId = String(body.berthId);
      if (body.ata) call.ata = new Date(String(body.ata)).toISOString();
      if (body.atd) call.atd = new Date(String(body.atd)).toISOString();
      if (body.notes !== undefined) call.notes = text(body.notes);
      return vesselSummary(data, call);
    },
  },
  {
    method: "GET",
    path: "/vessel-calls/:id/parcels",
    answer: ({ data, ids }) => vesselDetail(data, find(data.vesselCalls, ids[0], "Vessel call")).parcels,
  },
  {
    method: "POST",
    path: "/vessel-calls/:id/parcels",
    roles: CAN_PLAN,
    answer: ({ data, ids, body }) => {
      const call = find(data.vesselCalls, ids[0], "Vessel call");
      const product = find(data.products, body.productId, "Product");
      refuseIf(positiveNumberProblem(body.nominatedVolume, "a volume"));
      const parcel: Parcel = {
        id: newId(),
        vesselCallId: call.id,
        productId: product.id,
        nominatedVolume: body.nominatedVolume as number,
        owner: text(body.owner),
        qualitySpec: text(body.qualitySpec),
        status: "NOMINATED",
        allocatedTankId: null,
        createdAt: now(),
      };
      data.parcels.push(parcel);
      return withProduct(data, parcel);
    },
  },
  {
    method: "POST",
    path: "/parcels/:id/allocate-tank",
    roles: CAN_PLAN,
    answer: ({ data, ids, body }) => {
      const parcel = find(data.parcels, ids[0], "Parcel");
      const tank = find(data.tanks, body.tankId, "Tank");
      const { availableCapacity } = tankSummary(data, tank);
      const { product } = withProduct(data, parcel);
      refuseIf(
        tank.status !== "AVAILABLE" && `Tank ${tank.code} is not available (current status: ${tank.status})`,
        409
      );
      refuseIf(
        availableCapacity < parcel.nominatedVolume &&
          `Insufficient capacity. Available: ${availableCapacity.toFixed(1)} m³, Required: ${parcel.nominatedVolume} m³`,
        409
      );
      refuseIf(
        !tank.productIds.includes(product.id) && `Tank ${tank.code} is not compatible with product ${product.name}`,
        409
      );
      parcel.allocatedTankId = tank.id;
      parcel.status = "ALLOCATED";
      tank.status = "ALLOCATED";
      return withProduct(data, parcel);
    },
  },

  // Tanks, products and berths
  {
    method: "GET",
    path: "/tanks",
    answer: ({ data }) => data.tanks.filter(isAtHome).map((tank) => tankSummary(data, tank)),
  },
  {
    method: "GET",
    path: "/tanks/:id",
    answer: ({ data, ids }): TankDetail => {
      const tank = find(data.tanks, ids[0], "Tank");
      const readings = data.ullageReadings.filter((reading) => reading.tankId === tank.id);
      return { ...tankSummary(data, tank), ullageReadings: readings.sort(newestFirst).slice(0, 10) };
    },
  },
  {
    method: "POST",
    path: "/tanks/recommend",
    roles: CAN_PLAN,
    answer: ({ data, body }): TankRecommendation[] => {
      const volume = Number(body.volume);
      return data.tanks
        .filter(isAtHome)
        .filter((tank) => tank.status === "AVAILABLE" && tank.productIds.includes(String(body.productId)))
        .map((entry) => {
          const tank = tankSummary(data, entry);
          const hasCapacity = tank.availableCapacity >= volume;
          return {
            ...tank,
            hasCapacity,
            reason: hasCapacity
              ? `${tank.availableCapacity.toFixed(0)} m³ available (${Math.round((volume / tank.availableCapacity) * 100)}% fill after transfer)`
              : `Insufficient capacity: ${tank.availableCapacity.toFixed(0)} m³ available, ${volume} m³ needed`,
          };
        })
        .sort((a, b) => Number(b.hasCapacity) - Number(a.hasCapacity) || a.availableCapacity - b.availableCapacity);
    },
  },
  {
    method: "GET",
    path: "/products",
    answer: ({ data }): ProductSummary[] =>
      [...data.products]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((product) => ({
          ...product,
          _count: { tankProducts: data.tanks.filter((tank) => tank.productIds.includes(product.id)).length },
        })),
  },
  {
    method: "GET",
    path: "/berths",
    answer: ({ data }): BerthSummary[] =>
      data.berths.filter(isAtHome).map((berth) => {
        const call = data.vesselCalls.find(
          (entry) => entry.berthId === berth.id && ["ARRIVED", "BERTHED", "OPERATIONS"].includes(entry.status)
        );
        return { ...berth, currentVessel: call ?? null, isOccupied: call !== undefined };
      }),
  },

  // Terminals and what stands on them
  {
    method: "GET",
    path: "/terminals",
    answer: ({ data }): TerminalSummary[] =>
      data.terminals.map((terminal) => ({ ...terminal, _count: terminalDetail(data, terminal)._count })),
  },
  {
    method: "POST",
    path: "/terminals",
    roles: CAN_MANAGE,
    answer: ({ data, body }) => {
      const fields = terminalFields(body);
      refuseIf(data.terminals.some((entry) => entry.code === fields.code) && `${fields.code} is already in use.`, 409);
      const terminal: Terminal = {
        id: newId(),
        ...fields,
        location: text(body.location),
        description: text(body.description),
      };
      data.terminals.push(terminal);
      return terminal;
    },
  },
  {
    method: "GET",
    path: "/terminals/:id",
    answer: ({ data, ids }) => terminalDetail(data, find(data.terminals, ids[0], "Terminal")),
  },
  {
    method: "PATCH",
    path: "/terminals/:id",
    roles: CAN_MANAGE,
    answer: ({ data, ids, body }) => {
      const terminal = find(data.terminals, ids[0], "Terminal");
      const fields = terminalFields(body);
      const isTaken = data.terminals.some((entry) => entry.id !== terminal.id && entry.code === fields.code);
      refuseIf(isTaken && `${fields.code} is already in use.`, 409);
      return Object.assign(terminal, fields, { location: text(body.location), description: text(body.description) });
    },
  },
  {
    method: "POST",
    path: "/terminals/:id/tanks",
    roles: CAN_MANAGE,
    answer: (request) => {
      const { data, body } = request;
      const tank: DemoTank = {
        ...newAsset(data, data.tanks, request),
        capacityM3: positive(body.capacityM3, "a capacity"),
        currentLevelM3: 0,
        status: "AVAILABLE",
        tankType: text(body.tankType),
        heated: body.heated === true,
        temperatureC: null,
        hlaM3: positive(body.hlaM3, "the high level alarm"),
        hhlaM3: positive(body.hhlaM3, "the high-high level alarm"),
        productIds: [],
      };
      data.tanks.push(tank);
      return tank;
    },
  },
  {
    method: "POST",
    path: "/terminals/:id/pipelines",
    roles: CAN_MANAGE,
    answer: (request) => {
      const { data, body } = request;
      const pipeline: Pipeline = {
        ...newAsset(data, data.pipelines, request),
        diameterMm: positive(body.diameterMm, "a diameter"),
        lengthM: positive(body.lengthM, "a length"),
        maxFlowRate: positive(body.maxFlowRate, "a maximum flow"),
      };
      data.pipelines.push(pipeline);
      return pipeline;
    },
  },
  {
    method: "POST",
    path: "/terminals/:id/berths",
    roles: CAN_MANAGE,
    answer: (request) => {
      const { data, body } = request;
      const berth: Berth = {
        ...newAsset(data, data.berths, request),
        maxLOA: positive(body.maxLOA, "a maximum length"),
        maxDraft: positive(body.maxDraft, "a maximum draft"),
      };
      data.berths.push(berth);
      return berth;
    },
  },
  {
    method: "POST",
    path: "/terminals/:id/pumps",
    roles: CAN_MANAGE,
    answer: (request) => {
      const { data, body } = request;
      const pump: Pump = {
        ...newAsset(data, data.pumps, request),
        status: "STOPPED",
        maxFlowRate: positive(body.maxFlowRate, "a maximum flow"),
      };
      data.pumps.push(pump);
      return pump;
    },
  },
  {
    method: "POST",
    path: "/terminals/:id/valves",
    roles: CAN_MANAGE,
    answer: (request) => {
      const { data } = request;
      const valve: Valve = { ...newAsset(data, data.valves, request), state: "CLOSED" };
      data.valves.push(valve);
      return valve;
    },
  },

  // Transfers
  {
    method: "GET",
    path: "/transfers",
    answer: ({ data, user, query }) => {
      const status = query.get("status");
      const transfers = visibleTransfers(data, user)
        .filter((transfer) => !status || transfer.status === status)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((transfer) => transferSummary(data, transfer));
      return page(transfers, query);
    },
  },
  {
    method: "POST",
    path: "/transfers",
    roles: CAN_PLAN,
    answer: ({ data, user, body }) => {
      refuseIf(positiveNumberProblem(body.plannedVolume, "a planned volume"));
      const sourceId = text(body.sourceId);
      const destId = text(body.destId);
      if (!sourceId || !destId) throw new ApiError(400, "Choose where the product comes from and where it goes.");
      const parcel = body.parcelId ? withProduct(data, find(data.parcels, body.parcelId, "Parcel")) : null;

      const year = new Date().getFullYear();
      const used = data.transfers.filter((entry) => entry.transferNumber.startsWith(`TRF-${year}`)).length;
      const transfer: Transfer = {
        id: newId(),
        transferNumber: `TRF-${year}-${String(used + 1).padStart(4, "0")}`,
        parcelId: parcel?.id ?? null,
        type: String(body.type),
        status: "PLANNED",
        sourceType: String(body.sourceType),
        sourceId,
        destType: String(body.destType),
        destId,
        plannedVolume: body.plannedVolume as number,
        actualVolume: null,
        flowRateM3h: null,
        startTime: null,
        endTime: null,
        createdAt: now(),
      };
      for (const code of transferTankCodes(transfer)) {
        const tank = data.tanks.find((entry) => entry.code === code);
        if (!tank) throw new ApiError(404, `Tank ${code} not found`);
        const role = transfer.destType === "tank" && code === destId ? "receiving" : "delivering";
        refuseIf(tankProblem(tankSummary(data, tank), role, transfer.plannedVolume, parcel?.product), 409);
      }
      data.transfers.push(transfer);
      logEvent(
        data,
        transfer.id,
        "TRANSFER_CREATED",
        user.id,
        eventNote.created(transfer.type, transfer.plannedVolume, parcel?.product.name)
      );
      return transferSummary(data, transfer);
    },
  },
  {
    method: "GET",
    path: "/transfers/:id",
    answer: ({ data, ids }) => transferDetail(data, find(data.transfers, ids[0], "Transfer")),
  },
  {
    method: "PUT",
    path: "/transfers/:id/status",
    roles: CAN_OPERATE,
    answer: ({ data, user, ids, body }) => {
      const transfer = find(data.transfers, ids[0], "Transfer");
      const from = transfer.status;
      const next = String(body.status) as TransferStatus;
      const reason = text(body.reason);
      const allowed = VALID_TRANSITIONS[from];
      refuseIf(
        !allowed.includes(next) &&
          `Invalid status transition: ${from} → ${next}. Allowed: ${allowed.join(", ") || "none"}`
      );
      requireRole(user, rolesForMove(from, next));
      const resuming = from === "PAUSED" && next === "IN_PROGRESS";
      refuseIf(resuming && !reason && "Give a reason for resuming the transfer.");
      refuseIf(transitionBlocker(factsOf(data, transfer), next), 409);

      applyStatus(data, transfer, next);
      const events: Partial<Record<TransferStatus, [type: string, notes: string | null]>> = {
        IN_PROGRESS: [resuming ? "TRANSFER_RESUMED" : "TRANSFER_STARTED", reason],
        PAUSED: ["TRANSFER_PAUSED", reason],
        COMPLETING: ["TRANSFER_COMPLETED", eventNote.pumpingFinished()],
        COMPLETED: ["TRANSFER_COMPLETED", eventNote.closed()],
        TERMINATED: ["TRANSFER_TERMINATED", reason],
      };
      const event = events[next];
      if (event) logEvent(data, transfer.id, event[0], user.id, event[1]);
      return transferSummary(data, transfer);
    },
  },
  {
    method: "POST",
    path: "/transfers/:id/emergency-stop",
    roles: CAN_OPERATE,
    answer: ({ data, user, ids, body }) => {
      const transfer = find(data.transfers, ids[0], "Transfer");
      const reason = text(body.reason);
      refuseIf(!reason && "Reason is required for emergency stop");
      refuseIf(transfer.status !== "IN_PROGRESS" && "Emergency stop only available for in-progress transfers");
      applyStatus(data, transfer, "PAUSED");
      logEvent(data, transfer.id, "EMERGENCY_STOP", user.id, reason);
      return transferSummary(data, transfer);
    },
  },
  {
    method: "POST",
    path: "/transfers/:id/flow-rate",
    roles: CAN_OPERATE,
    answer: ({ data, user, ids, body }) => {
      const transfer = find(data.transfers, ids[0], "Transfer");
      refuseIf(positiveNumberProblem(body.flowRate, "a flow rate"));
      refuseIf(transfer.status !== "IN_PROGRESS" && "The flow rate can only be recorded while pumping.");
      transfer.flowRateM3h = body.flowRate as number;
      logEvent(data, transfer.id, "FLOW_RATE_CHANGE", user.id, eventNote.flowRate(transfer.flowRateM3h));
      return { id: newId(), transferId: transfer.id, flowRateM3h: transfer.flowRateM3h, timestamp: now() };
    },
  },
  {
    method: "POST",
    path: "/transfers/:id/ullage",
    roles: CAN_OPERATE,
    answer: ({ data, user, ids, body }) => {
      const transfer = find(data.transfers, ids[0], "Transfer");
      const tank = find(data.tanks, body.tankId, "Tank");
      const { readingType, value, temperature } = body;
      refuseIf(readingProblem(factsOf(data, transfer), tank, { readingType, value, temperature }));
      refuseIfCertified(data, transfer);

      const reading = {
        id: newId(),
        transferId: transfer.id,
        tankId: tank.id,
        readingType: readingType as string,
        valueM3: value as number,
        temperatureC: (temperature as number | null | undefined) ?? null,
        observedBy: user.id,
        timestamp: now(),
      };
      data.ullageReadings.push(reading);
      tank.currentLevelM3 = reading.valueM3;
      tank.temperatureC = reading.temperatureC ?? tank.temperatureC;
      transfer.actualVolume = shoreFigure(factsOf(data, transfer))?.volumeM3 ?? null;
      refreshCertificate(data, transfer);
      logEvent(
        data,
        transfer.id,
        "ULLAGE_READING",
        user.id,
        eventNote.reading(reading.readingType, tank.code, reading.valueM3, reading.temperatureC)
      );
      return reading;
    },
  },
  {
    method: "POST",
    path: "/transfers/:id/ship-figures",
    roles: CAN_SUPERVISE,
    answer: ({ data, user, ids, body }) => {
      const transfer = find(data.transfers, ids[0], "Transfer");
      refuseIf(positiveNumberProblem(body.volume, "the ship's figure"));
      refuseIf(
        !canRecordShipFigure(transfer) &&
          `The ship's figure cannot be recorded while the transfer is ${statusWords(transfer.status)}.`
      );
      refuseIfCertified(data, transfer);
      const figure = {
        id: newId(),
        transferId: transfer.id,
        reportedBy: user.id,
        volumeM3: body.volume as number,
        timestamp: now(),
      };
      data.shipFigures.push(figure);
      logEvent(data, transfer.id, "SHIP_FIGURE_RECORDED", user.id, eventNote.shipFigure(figure.volumeM3));
      return figure;
    },
  },
  {
    method: "GET",
    path: "/transfers/:id/events",
    answer: ({ data, ids }) => timeline(data, find(data.transfers, ids[0], "Transfer").id),
  },
  {
    method: "POST",
    path: "/transfers/:id/communications",
    roles: CAN_WRITE,
    answer: ({ data, user, ids, body }) => {
      const transfer = find(data.transfers, ids[0], "Transfer");
      const message = text(body.message);
      if (!message) throw new ApiError(400, "Enter a message.");
      refuseIf(isLocked(transfer.status) && LOCKED_MESSAGE);
      const entry: Communication = { id: newId(), transferId: transfer.id, userId: user.id, message, timestamp: now() };
      data.communications.push(entry);
      logEvent(data, transfer.id, "COMMUNICATION", user.id, message);
      return withUser(data, entry);
    },
  },

  // Safety checklist
  {
    method: "GET",
    path: "/transfers/:id/isgott",
    answer: ({ data, ids }) => {
      const checklist = data.checklists.find((entry) => entry.transferId === ids[0]);
      if (!checklist) throw new ApiError(404, "Checklist not found");
      return checklist;
    },
  },
  {
    method: "POST",
    path: "/transfers/:id/isgott",
    roles: CAN_SUPERVISE,
    answer: ({ data, ids }) => {
      const transfer = find(data.transfers, ids[0], "Transfer");
      refuseIf(
        data.checklists.some((entry) => entry.transferId === transfer.id) &&
          "ISGOTT checklist already exists for this transfer",
        409
      );
      refuseIf(isLocked(transfer.status) && LOCKED_MESSAGE);
      const checklist: Checklist = {
        id: newId(),
        transferId: transfer.id,
        templateVersion: "ISGOTT 7th Edition",
        terminalSignatory: null,
        vesselSignatory: null,
        terminalSignedAt: null,
        vesselSignedAt: null,
        completedAt: null,
        createdAt: now(),
        items: CHECKLIST_ITEMS.map((item) => ({
          ...item,
          id: newId(),
          status: "PENDING",
          comment: null,
          checkedBy: null,
          checkedAt: null,
        })),
      };
      data.checklists.push(checklist);
      if (transfer.status === "PLANNED") applyStatus(data, transfer, "AWAITING_CHECKLIST");
      return checklist;
    },
  },
  {
    method: "PUT",
    path: "/isgott/:id/items/:id",
    roles: CAN_SUPERVISE,
    answer: ({ data, user, ids, body }) => {
      const checklist = find(data.checklists, ids[0], "Checklist");
      const item = find(checklist.items, ids[1], "Checklist item");
      refuseIf(isSigned(checklist) && "The checklist is signed, so its answers can no longer change.", 409);
      refuseIf(checklistAnswerProblem(body.status, body.comment));
      item.status = body.status as typeof item.status;
      item.comment = text(body.comment);
      item.checkedBy = user.id;
      item.checkedAt = now();
      if (!checklist.completedAt && unansweredItems(checklist) === 0) {
        checklist.completedAt = now();
        logEvent(data, checklist.transferId, "CHECKLIST_COMPLETED", user.id, eventNote.checklistAnswered());
      }
      return item;
    },
  },
  {
    method: "POST",
    path: "/isgott/:id/sign",
    roles: CAN_SUPERVISE,
    answer: ({ data, user, ids, body }) => {
      const checklist = find(data.checklists, ids[0], "Checklist");
      const { party, name } = signature(user, body);
      const open = unansweredItems(checklist);
      refuseIf(open > 0 && `Answer all items before signing. ${open} still open.`, 409);
      refuseIf(checklist[`${party}SignedAt`] && `The ${party} has already signed.`, 409);
      checklist[`${party}Signatory`] = name;
      checklist[`${party}SignedAt`] = now();
      logEvent(data, checklist.transferId, "CHECKLIST_SIGNED", user.id, eventNote.signed(party, name));
      return checklist;
    },
  },

  // Certificate, reconciliation and closing
  {
    method: "POST",
    path: "/transfers/:id/certificate",
    roles: CAN_SUPERVISE,
    answer: ({ data, user, ids }) => {
      const transfer = find(data.transfers, ids[0], "Transfer");
      refuseIf(
        data.certificates.some((entry) => entry.transferId === transfer.id) &&
          "This transfer already has a quantity certificate.",
        409
      );
      const result = certificateFigures(factsOf(data, transfer), transferSummary(data, transfer).parcel?.product);
      if (result.problem !== null) throw new ApiError(409, result.problem);
      const certificate: Certificate = {
        id: newId(),
        transferId: transfer.id,
        ...result.figures,
        terminalSignatory: null,
        vesselSignatory: null,
        signedAt: null,
        createdAt: now(),
      };
      data.certificates.push(certificate);
      logEvent(data, transfer.id, "CERTIFICATE_GENERATED", user.id, eventNote.certificate(certificate.netVolume15C));
      return certificate;
    },
  },
  {
    method: "POST",
    path: "/certificates/:id/sign",
    roles: CAN_SUPERVISE,
    answer: ({ data, user, ids, body }) => {
      const certificate = find(data.certificates, ids[0], "Certificate");
      const { party, name } = signature(user, body);
      refuseIf(certificate[`${party}Signatory`] && `The ${party} has already signed.`, 409);
      certificate[`${party}Signatory`] = name;
      if (certificate.terminalSignatory && certificate.vesselSignatory) certificate.signedAt = now();
      logEvent(data, certificate.transferId, "CERTIFICATE_SIGNED", user.id, eventNote.signed(party, name));
      return certificate;
    },
  },
  {
    method: "POST",
    path: "/transfers/:id/variance-explain",
    roles: CAN_SUPERVISE,
    answer: ({ data, user, ids, body }) => {
      const transfer = find(data.transfers, ids[0], "Transfer");
      const explanation = text(body.explanation);
      const category = String(body.category);
      refuseIf(isLocked(transfer.status) && LOCKED_MESSAGE);
      if (!explanation) throw new ApiError(400, "Explain the difference.");
      refuseIf(!VARIANCE_CATEGORIES.includes(category) && "Choose what caused the difference.");
      const { worst } = reconcile(factsOf(data, transfer));
      if (!worst) throw new ApiError(409, "There are no two figures to compare yet.");
      const variance = {
        id: newId(),
        transferId: transfer.id,
        variancePct: worst.differencePct,
        category,
        explanation,
        resolvedBy: user.id,
        resolvedAt: now(),
      };
      data.variances = [...data.variances.filter((entry) => entry.transferId !== transfer.id), variance];
      logEvent(data, transfer.id, "VARIANCE_ALERT", user.id, eventNote.explained(explanation));
      return variance;
    },
  },
  {
    method: "POST",
    path: "/transfers/:id/close",
    roles: CAN_SUPERVISE,
    answer: ({ data, user, ids }) => {
      const transfer = find(data.transfers, ids[0], "Transfer");
      refuseIf(transfer.status !== "PENDING_CLOSURE" && "Transfer must be in PENDING_CLOSURE to close");
      refuseIf(closureBlocker(factsOf(data, transfer)), 409);
      applyStatus(data, transfer, "COMPLETED");
      logEvent(data, transfer.id, "TRANSFER_COMPLETED", user.id, eventNote.closed());
      return transferSummary(data, transfer);
    },
  },

  // Activity across all transfers
  {
    method: "GET",
    path: "/activity",
    answer: ({ data, user, query }): ActivityEvent[] => {
      const events = visibleTransfers(data, user).flatMap((transfer) =>
        timeline(data, transfer.id).map((event) => ({
          ...event,
          transfer: { id: transfer.id, transferNumber: transfer.transferNumber },
        }))
      );
      return events.sort(newestFirst).slice(0, Number(query.get("limit") ?? 50));
    },
  },
];
