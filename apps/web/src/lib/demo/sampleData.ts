import { CHECKLIST_ITEMS, eventNote, type TransferStatus } from "@/lib/transferRules";
import type {
  Berth,
  Certificate,
  Checklist,
  Communication,
  Parcel,
  Pipeline,
  Product,
  Pump,
  ShipFigure,
  Tank,
  Terminal,
  Transfer,
  TransferEvent,
  UllageReading,
  User,
  Valve,
  Variance,
  VesselCall,
} from "@/lib/types";
import { DEMO_USERS } from "./users";

export type DemoTank = Tank & { productIds: string[] };

/** The terminal the demo's users work at. */
export const HOME_TERMINAL_ID = "terminal-1";

/** The demo's tables. */
export interface DemoData {
  users: User[];
  terminals: Terminal[];
  products: Product[];
  tanks: DemoTank[];
  berths: Berth[];
  pipelines: Pipeline[];
  pumps: Pump[];
  valves: Valve[];
  vesselCalls: VesselCall[];
  parcels: Parcel[];
  transfers: Transfer[];
  events: TransferEvent[];
  ullageReadings: UllageReading[];
  shipFigures: ShipFigure[];
  checklists: Checklist[];
  certificates: Certificate[];
  variances: Variance[];
  communications: Communication[];
}

/**
 * One invented day at the terminal, with a transfer at every stage so each step
 * can be tried straight away. All times count back from `now`.
 *
 * The figures have to agree with each other: a tank's level is its last
 * reading, and only receives products it is approved for.
 */
export function createSampleData(now: Date): DemoData {
  const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString();
  const [, terminalManager, operationsManager, planner, fieldOperator] = DEMO_USERS;

  // ─── Terminal ────────────────────────────────────────────────────────
  const terminalId = HOME_TERMINAL_ID;
  const terminals: Terminal[] = [
    {
      id: terminalId,
      name: "Al Chem Terminal 1",
      code: "ALC-T1",
      location: "Industrial Zone A, Port Area",
      description: "Primary chemical storage and distribution terminal",
    },
  ];

  const product = (
    name: string,
    code: string,
    color: string,
    density: number,
    flashPoint: number,
    [minTemp, maxTemp]: [number, number],
    hazardClass = "3"
  ): Product => ({
    id: `prod-${code.toLowerCase()}`,
    name,
    code,
    color,
    density,
    flashPoint,
    minTemp,
    maxTemp,
    vocRegulated: code !== "AAC",
    hazardClass,
  });

  const products = [
    product("Methanol", "MEOH", "#3B82F6", 791, 11, [-5, 35]),
    product("Ethanol", "ETOH", "#10B981", 789, 13, [-5, 40]),
    product("Benzene", "BNZ", "#F59E0B", 876, -11, [5, 30]),
    product("Xylene", "XYL", "#8B5CF6", 864, 27, [0, 35]),
    product("Toluene", "TOL", "#EF4444", 867, 4, [-5, 30]),
    product("Acetic Acid", "AAC", "#06B6D4", 1049, 39, [16, 40], "8"),
  ];

  const tank = (
    number: number,
    capacityM3: number,
    currentLevelM3: number,
    status: Tank["status"],
    productCodes: string[],
    temperatureC: number | null = null
  ): DemoTank => ({
    id: `tank-${number}`,
    name: `Tank ${number}`,
    code: `T${number}`,
    capacityM3,
    currentLevelM3,
    status,
    tankType: capacityM3 >= 8000 ? "Floating roof" : "Fixed roof",
    heated: productCodes.includes("AAC"),
    temperatureC,
    hlaM3: capacityM3 * 0.9,
    hhlaM3: capacityM3 * 0.95,
    terminalId,
    productIds: productCodes.map((code) => `prod-${code.toLowerCase()}`),
  });

  const tanks = [
    tank(101, 5000, 2250, "IN_USE", ["MEOH", "ETOH"], 24),
    tank(102, 5000, 4561.1, "AVAILABLE", ["MEOH", "ETOH"], 23.6),
    tank(103, 8000, 0, "AVAILABLE", ["BNZ", "TOL", "XYL"]),
    tank(104, 8000, 4500, "AVAILABLE", ["BNZ", "TOL", "XYL"], 22.4),
    tank(201, 3000, 500, "AVAILABLE", ["AAC"], 21.5),
    tank(202, 3000, 2200, "AVAILABLE", ["AAC"], 21.8),
    tank(301, 10000, 5994.2, "AVAILABLE", ["MEOH"], 24.5),
    tank(302, 10000, 5150, "IN_USE", ["ETOH"], 23.9),
    tank(401, 2000, 0, "ALLOCATED", ["TOL"]),
    tank(402, 2000, 1612.1, "IN_USE", ["XYL"], 25.2),
    tank(501, 15000, 0, "AVAILABLE", ["MEOH", "ETOH"]),
    tank(502, 15000, 0, "ALLOCATED", ["BNZ", "TOL"]),
  ];

  const berths: Berth[] = [
    { id: "berth-1", name: "Berth 1 — Deep Water", code: "B1", maxDraft: 12, maxLOA: 200, terminalId },
    { id: "berth-2", name: "Berth 2 — Chemical Jetty", code: "B2", maxDraft: 10, maxLOA: 180, terminalId },
    { id: "berth-3", name: "Berth 3 — Barge Dock", code: "B3", maxDraft: 6, maxLOA: 100, terminalId },
  ];

  const pipelines: Pipeline[] = [
    { id: "PL-01", name: "Berth 1 to tank farm", code: "PL-01", diameterMm: 300, lengthM: 850, maxFlowRate: 500, terminalId },
    { id: "PL-02", name: "Berth 2 to tank farm", code: "PL-02", diameterMm: 250, lengthM: 620, maxFlowRate: 400, terminalId },
    { id: "PL-03", name: "Berth 3 to tank farm", code: "PL-03", diameterMm: 200, lengthM: 480, maxFlowRate: 300, terminalId },
  ];

  const pumps = ["P-001", "P-002", "P-003", "P-004"].map((code, index) => ({
    id: code,
    name: `Pump ${code}`,
    code,
    status: index === 0 ? ("RUNNING" as const) : ("STOPPED" as const),
    maxFlowRate: 500,
    terminalId,
  }));

  const openValves = ["V-B1-M", "V-P1-IN", "V-P1-OUT", "V-T101"];
  const valves = [
    "V-B1-M", "V-B2-M", "V-B3-M", "V-P1-IN", "V-P1-OUT", "V-P2-IN", "V-P2-OUT", "V-T101",
    "V-T102", "V-T103", "V-T104", "V-T201", "V-T202", "V-T301", "V-T302",
  ].map((code) => ({
    id: code,
    name: `Valve ${code}`,
    code,
    state: openValves.includes(code) ? ("OPEN" as const) : ("CLOSED" as const),
    terminalId,
  }));

  // ─── Ships and their cargo ───────────────────────────────────────────
  const vesselCalls: VesselCall[] = [
    {
      id: "call-noble",
      vesselName: "MT Chem Noble",
      imoNumber: "9345671",
      eta: hoursAgo(62),
      ata: hoursAgo(61),
      atd: hoursAgo(40),
      agent: "Global Ship Agency",
      status: "DEPARTED",
      berthId: "berth-1",
      notes: null,
      createdAt: hoursAgo(200),
    },
    {
      id: "call-voyager",
      vesselName: "MT Chem Voyager",
      imoNumber: "9876543",
      eta: hoursAgo(15),
      ata: hoursAgo(14),
      atd: null,
      agent: "Global Ship Agency",
      status: "OPERATIONS",
      berthId: "berth-1",
      notes: "Three parcels from Rotterdam: xylene first, then methanol, then benzene.",
      createdAt: hoursAgo(120),
    },
    {
      id: "call-global",
      vesselName: "MT Global Spirit",
      imoNumber: "9234562",
      eta: hoursAgo(12),
      ata: hoursAgo(11.5),
      atd: null,
      agent: "Pacific Shipping Co",
      status: "OPERATIONS",
      berthId: "berth-2",
      notes: "Loading ethanol from tank 302.",
      createdAt: hoursAgo(96),
    },
    {
      id: "call-trader",
      vesselName: "MT Pacific Trader",
      imoNumber: "9456784",
      eta: hoursAgo(4),
      ata: hoursAgo(3),
      atd: null,
      agent: "Pacific Shipping Co",
      status: "BERTHED",
      berthId: "berth-3",
      notes: "Safety checklist in progress before discharge.",
      createdAt: hoursAgo(72),
    },
    {
      id: "call-pacific",
      vesselName: "MT Pacific Spirit",
      imoNumber: "9123456",
      eta: hoursAgo(-120),
      ata: null,
      atd: null,
      agent: "Pacific Shipping Co",
      status: "SCHEDULED",
      berthId: "berth-2",
      notes: "Methanol discharge. No transfer set up yet.",
      createdAt: hoursAgo(30),
    },
  ];

  const parcel = (
    id: string,
    vesselCallId: string,
    productCode: string,
    nominatedVolume: number,
    owner: string,
    qualitySpec: string,
    status: Parcel["status"],
    tankNumber: number | null
  ): Parcel => ({
    id,
    vesselCallId,
    productId: `prod-${productCode.toLowerCase()}`,
    nominatedVolume,
    owner,
    qualitySpec,
    status,
    allocatedTankId: tankNumber ? `tank-${tankNumber}` : null,
    createdAt: vesselCalls.find((call) => call.id === vesselCallId)!.createdAt,
  });

  const parcels = [
    parcel("parcel-noble-meoh", "call-noble", "MEOH", 4500, "ChemCorp International", "ASTM D1152", "COMPLETED", 301),
    parcel("parcel-voyager-xyl", "call-voyager", "XYL", 1000, "Petrostar Trading", "ASTM D5211", "TRANSFERRING", 402),
    parcel("parcel-voyager-meoh", "call-voyager", "MEOH", 3000, "ChemCorp International", "ASTM D1152", "TRANSFERRING", 101),
    parcel("parcel-voyager-bnz", "call-voyager", "BNZ", 2000, "Petrostar Trading", "ASTM D4734", "ALLOCATED", 502),
    parcel("parcel-global-etoh", "call-global", "ETOH", 2500, "GreenEnergy Ltd", "ASTM D4806", "TRANSFERRING", 302),
    parcel("parcel-trader-tol", "call-trader", "TOL", 1500, "Petrostar Trading", "ASTM D841", "ALLOCATED", 401),
    parcel("parcel-pacific-meoh", "call-pacific", "MEOH", 2500, "GreenEnergy Ltd", "ASTM D1152", "NOMINATED", null),
  ];

  // ─── Transfers and everything recorded against them ──────────────────
  const transfers: Transfer[] = [];
  const events: TransferEvent[] = [];
  const ullageReadings: UllageReading[] = [];
  const shipFigures: ShipFigure[] = [];
  const checklists: Checklist[] = [];
  const certificates: Certificate[] = [];
  const communications: Communication[] = [];

  /** Adds a transfer and returns helpers that log against it, oldest first. */
  function addTransfer(details: {
    number: number;
    parcelId: string | null;
    type: string;
    status: TransferStatus;
    from: [type: string, id: string];
    to: [type: string, id: string];
    plannedVolume: number;
    actualVolume?: number;
    flowRate?: number;
    created: number;
    started?: number;
    ended?: number;
  }) {
    const id = `trf-${String(details.number).padStart(4, "0")}`;
    transfers.push({
      id,
      transferNumber: `TRF-${now.getFullYear()}-${String(details.number).padStart(4, "0")}`,
      parcelId: details.parcelId,
      type: details.type,
      status: details.status,
      sourceType: details.from[0],
      sourceId: details.from[1],
      destType: details.to[0],
      destId: details.to[1],
      plannedVolume: details.plannedVolume,
      actualVolume: details.actualVolume ?? null,
      flowRateM3h: details.flowRate ?? null,
      startTime: details.started === undefined ? null : hoursAgo(details.started),
      endTime: details.ended === undefined ? null : hoursAgo(details.ended),
      createdAt: hoursAgo(details.created),
    });

    const nextId = (list: { transferId: string }[], kind: string) =>
      `${id}-${kind}-${list.filter((entry) => entry.transferId === id).length + 1}`;

    const event = (hours: number, eventType: string, userId: string, notes: string | null = null) =>
      events.push({ id: nextId(events, "event"), transferId: id, eventType, timestamp: hoursAgo(hours), userId, notes });

    const productName = products.find(
      (p) => p.id === parcels.find((entry) => entry.id === details.parcelId)?.productId
    )?.name;
    event(details.created, "TRANSFER_CREATED", planner.id, eventNote.created(details.type, details.plannedVolume, productName));

    return {
      event,
      flowRate: (hours: number, value: number) =>
        event(hours, "FLOW_RATE_CHANGE", fieldOperator.id, eventNote.flowRate(value)),
      reading: (hours: number, tankNumber: number, readingType: string, value: number, temperature: number) => {
        ullageReadings.push({
          id: nextId(ullageReadings, "reading"),
          transferId: id,
          tankId: `tank-${tankNumber}`,
          readingType,
          valueM3: value,
          temperatureC: temperature,
          observedBy: fieldOperator.id,
          timestamp: hoursAgo(hours),
        });
        event(hours, "ULLAGE_READING", fieldOperator.id, eventNote.reading(readingType, `T${tankNumber}`, value, temperature));
      },
      shipFigure: (hours: number, value: number) => {
        shipFigures.push({
          id: nextId(shipFigures, "ship"),
          transferId: id,
          reportedBy: operationsManager.id,
          volumeM3: value,
          timestamp: hoursAgo(hours),
        });
        event(hours, "SHIP_FIGURE_RECORDED", operationsManager.id, eventNote.shipFigure(value));
      },
      message: (hours: number, userId: string, message: string) => {
        communications.push({ id: nextId(communications, "message"), transferId: id, userId, message, timestamp: hoursAgo(hours) });
        event(hours, "COMMUNICATION", userId, message);
      },
      /** `open` lists the items still unanswered, as "A8". Without it the checklist is signed by both sides. */
      checklist: (hours: number, vesselSignatory: string, open: string[] = []) => {
        const signed = open.length === 0;
        checklists.push({
          id: `${id}-checklist`,
          transferId: id,
          templateVersion: "ISGOTT 7th Edition",
          terminalSignatory: signed ? operationsManager.name : null,
          vesselSignatory: signed ? vesselSignatory : null,
          terminalSignedAt: signed ? hoursAgo(hours - 0.1) : null,
          vesselSignedAt: signed ? hoursAgo(hours - 0.2) : null,
          completedAt: signed ? hoursAgo(hours) : null,
          createdAt: hoursAgo(hours + 0.6),
          items: CHECKLIST_ITEMS.map(({ section, itemNumber, description }) => {
            const key = `${section}${itemNumber}`;
            const pending = open.includes(key);
            const notNeeded = key === "A2";
            return {
              id: `${id}-check-${key}`,
              section,
              itemNumber,
              description,
              status: pending ? "PENDING" : notNeeded ? "NOT_APPLICABLE" : "COMPLIANT",
              comment: notNeeded ? "Not used at this berth" : null,
              checkedBy: pending ? null : operationsManager.id,
              checkedAt: pending ? null : hoursAgo(hours + 0.1),
            };
          }),
        });
        if (signed) {
          event(hours, "CHECKLIST_COMPLETED", operationsManager.id, eventNote.checklistAnswered());
          event(hours - 0.1, "CHECKLIST_SIGNED", operationsManager.id, eventNote.signed("terminal", operationsManager.name));
          event(hours - 0.2, "CHECKLIST_SIGNED", operationsManager.id, eventNote.signed("vessel", vesselSignatory));
        }
      },
    };
  }

  // 1. Finished: methanol from MT Chem Noble, reconciled, certified and closed.
  const finished = addTransfer({
    number: 1,
    parcelId: "parcel-noble-meoh",
    type: "SHIP_TO_TANK",
    status: "COMPLETED",
    from: ["vessel", "call-noble"],
    to: ["tank", "T301"],
    plannedVolume: 4500,
    actualVolume: 4491.8,
    flowRate: 0,
    created: 70,
    started: 58,
    ended: 44.5,
  });
  finished.checklist(59, "Chief Officer, MT Chem Noble");
  finished.reading(58.3, 301, "opening", 1502.4, 22.8);
  finished.event(58, "TRANSFER_STARTED", operationsManager.id);
  finished.flowRate(57.9, 340);
  finished.reading(51, 301, "current", 3862.5, 23.9);
  finished.event(44.5, "TRANSFER_COMPLETED", operationsManager.id, eventNote.pumpingFinished());
  finished.reading(44.2, 301, "closing", 5994.2, 24.5);
  finished.shipFigure(44, 4497.2);
  certificates.push({
    id: "trf-0001-certificate",
    transferId: "trf-0001",
    grossVolumeM3: 4491.8,
    netVolume15C: 4440.59,
    density: 791,
    temperatureC: 24.5,
    terminalSignatory: terminalManager.name,
    vesselSignatory: "Chief Officer, MT Chem Noble",
    signedAt: hoursAgo(43),
    createdAt: hoursAgo(43.4),
  });
  finished.event(43.4, "CERTIFICATE_GENERATED", terminalManager.id, eventNote.certificate(4440.59));
  finished.event(43.2, "CERTIFICATE_SIGNED", terminalManager.id, eventNote.signed("terminal", terminalManager.name));
  finished.event(43, "CERTIFICATE_SIGNED", terminalManager.id, eventNote.signed("vessel", "Chief Officer, MT Chem Noble"));
  finished.event(42.5, "TRANSFER_COMPLETED", terminalManager.id, eventNote.closed());

  // 2. Finished: one road tanker, no ship involved.
  const truck = addTransfer({
    number: 2,
    parcelId: null,
    type: "TANK_TO_TRUCK",
    status: "COMPLETED",
    from: ["tank", "T102"],
    to: ["truck", "Truck bay 1"],
    plannedVolume: 30,
    actualVolume: 29.9,
    flowRate: 0,
    created: 28,
    started: 27,
    ended: 26.4,
  });
  truck.reading(27.1, 102, "opening", 4591, 23.5);
  truck.event(27, "TRANSFER_STARTED", fieldOperator.id);
  truck.event(26.4, "TRANSFER_COMPLETED", fieldOperator.id, eventNote.pumpingFinished());
  truck.reading(26.3, 102, "closing", 4561.1, 23.6);
  truck.event(26, "TRANSFER_COMPLETED", operationsManager.id, eventNote.closed());

  // 3. Waiting to be closed: the shore measured less than the ship says it sent.
  const disputed = addTransfer({
    number: 3,
    parcelId: "parcel-voyager-xyl",
    type: "SHIP_TO_TANK",
    status: "PENDING_CLOSURE",
    from: ["vessel", "call-voyager"],
    to: ["tank", "T402"],
    plannedVolume: 1000,
    actualVolume: 992.1,
    flowRate: 0,
    created: 20,
    started: 11.2,
    ended: 6,
  });
  disputed.checklist(12.2, "Chief Officer, MT Chem Voyager");
  disputed.reading(11.5, 402, "opening", 620, 21.9);
  disputed.event(11.2, "TRANSFER_STARTED", operationsManager.id);
  disputed.flowRate(11.1, 200);
  disputed.reading(8, 402, "current", 1238.4, 23.8);
  disputed.event(6, "TRANSFER_COMPLETED", operationsManager.id, eventNote.pumpingFinished());
  disputed.reading(5.8, 402, "closing", 1612.1, 25.2);
  disputed.shipFigure(5.7, 998.6);

  // 4. Paused: loading ethanol onto MT Global Spirit.
  const paused = addTransfer({
    number: 4,
    parcelId: "parcel-global-etoh",
    type: "TANK_TO_SHIP",
    status: "PAUSED",
    from: ["tank", "T302"],
    to: ["vessel", "call-global"],
    plannedVolume: 2500,
    actualVolume: 1050,
    flowRate: 0,
    created: 19.5,
    started: 8.5,
  });
  paused.checklist(9.6, "Chief Officer, MT Global Spirit");
  paused.reading(8.7, 302, "opening", 6200, 23.7);
  paused.event(8.5, "TRANSFER_STARTED", operationsManager.id);
  paused.flowRate(8.4, 145);
  paused.reading(4.5, 302, "current", 5621.5, 23.8);
  paused.reading(1.3, 302, "current", 5150, 23.9);
  paused.shipFigure(1.25, 1052.4);
  paused.event(1.2, "TRANSFER_PAUSED", fieldOperator.id, "Ship is changing cargo tanks");
  paused.message(1.1, fieldOperator.id, "VHF, ship to shore: hold loading for about an hour, changing cargo tanks.");

  // 5. Under way: methanol from MT Chem Voyager.
  const active = addTransfer({
    number: 5,
    parcelId: "parcel-voyager-meoh",
    type: "SHIP_TO_TANK",
    status: "IN_PROGRESS",
    from: ["vessel", "call-voyager"],
    to: ["tank", "T101"],
    plannedVolume: 3000,
    actualVolume: 1050,
    flowRate: 250,
    created: 19,
    started: 5.3,
  });
  active.checklist(5.9, "Chief Officer, MT Chem Voyager");
  active.reading(5.5, 101, "opening", 1200, 23.1);
  active.event(5.3, "TRANSFER_STARTED", operationsManager.id);
  active.flowRate(5.25, 150);
  active.message(4.4, operationsManager.id, "VHF, shore to ship: lines checked, ready for full rate.");
  active.flowRate(4.3, 250);
  active.reading(3.3, 101, "current", 1592, 23.5);
  active.reading(0.6, 101, "current", 2250, 24);
  active.shipFigure(0.5, 1053);

  // 6. Next to start: three checklist items and both signatures are open.
  const waiting = addTransfer({
    number: 6,
    parcelId: "parcel-trader-tol",
    type: "SHIP_TO_TANK",
    status: "AWAITING_CHECKLIST",
    from: ["vessel", "call-trader"],
    to: ["tank", "T401"],
    plannedVolume: 1500,
    created: 3.8,
  });
  waiting.checklist(0.4, "", ["A8", "B3", "B7"]);
  waiting.message(0.3, operationsManager.id, "In person: jetty walk-round done, three checks left before signing.");

  return {
    users: DEMO_USERS,
    terminals,
    products,
    tanks,
    berths,
    pipelines,
    pumps,
    valves,
    vesselCalls,
    parcels,
    transfers,
    events,
    ullageReadings,
    shipFigures,
    checklists,
    certificates,
    variances: [],
    communications,
  };
}
