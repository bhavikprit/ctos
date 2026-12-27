import type { Role, TransferStatus } from "@/lib/transferRules";

/** Records as the API returns them. The in-browser demo returns the same shapes. */

export type { Role, TransferStatus };

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export type UserRef = Pick<User, "id" | "name" | "role">;

export interface Product {
  id: string;
  name: string;
  code: string;
  color: string;
  density: number | null;
  flashPoint: number | null;
  maxTemp: number | null;
  minTemp: number | null;
  vocRegulated: boolean;
  hazardClass: string | null;
}

export interface Tank {
  id: string;
  name: string;
  code: string;
  capacityM3: number;
  currentLevelM3: number;
  status: "AVAILABLE" | "ALLOCATED" | "IN_USE" | "CLEANING" | "MAINTENANCE" | "OUT_OF_SERVICE";
  tankType: string | null;
  heated: boolean;
  temperatureC: number | null;
  hlaM3: number;
  hhlaM3: number;
  terminalId: string;
}

export interface Berth {
  id: string;
  name: string;
  code: string;
  maxDraft: number | null;
  maxLOA: number | null;
  terminalId: string;
}

export interface Pipeline {
  id: string;
  name: string;
  code: string;
  diameterMm: number;
  lengthM: number;
  maxFlowRate: number;
  terminalId: string;
}

export interface Pump {
  id: string;
  name: string;
  code: string;
  status: "STOPPED" | "RUNNING" | "FAULT";
  maxFlowRate: number | null;
  terminalId: string;
}

export interface Valve {
  id: string;
  name: string;
  code: string;
  state: "OPEN" | "CLOSED" | "LOCKED";
  terminalId: string;
}

export interface Terminal {
  id: string;
  name: string;
  code: string;
  location: string | null;
  description: string | null;
}

export interface VesselCall {
  id: string;
  vesselName: string;
  imoNumber: string | null;
  eta: string;
  ata: string | null;
  atd: string | null;
  agent: string | null;
  status: "SCHEDULED" | "ARRIVED" | "BERTHED" | "OPERATIONS" | "COMPLETED" | "DEPARTED";
  berthId: string | null;
  notes: string | null;
  createdAt: string;
}

export interface Parcel {
  id: string;
  vesselCallId: string;
  productId: string;
  nominatedVolume: number;
  owner: string | null;
  qualitySpec: string | null;
  status: "NOMINATED" | "ALLOCATED" | "TRANSFERRING" | "COMPLETED" | "CANCELLED";
  allocatedTankId: string | null;
  createdAt: string;
}

export interface Transfer {
  id: string;
  transferNumber: string;
  parcelId: string | null;
  type: string;
  status: TransferStatus;
  sourceType: string;
  sourceId: string;
  destType: string;
  destId: string;
  plannedVolume: number;
  actualVolume: number | null;
  flowRateM3h: number | null;
  startTime: string | null;
  endTime: string | null;
  createdAt: string;
}

export interface TransferEvent {
  id: string;
  transferId: string;
  eventType: string;
  timestamp: string;
  userId: string | null;
  notes: string | null;
}

export interface UllageReading {
  id: string;
  transferId: string;
  tankId: string;
  readingType: string;
  valueM3: number;
  temperatureC: number | null;
  observedBy: string;
  timestamp: string;
}

export interface ShipFigure {
  id: string;
  transferId: string;
  reportedBy: string;
  volumeM3: number;
  timestamp: string;
}

export interface Checklist {
  id: string;
  transferId: string;
  templateVersion: string;
  terminalSignatory: string | null;
  vesselSignatory: string | null;
  terminalSignedAt: string | null;
  vesselSignedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  items: {
    id: string;
    section: "A" | "B";
    itemNumber: number;
    description: string;
    status: "PENDING" | "COMPLIANT" | "NON_COMPLIANT" | "NOT_APPLICABLE";
    comment: string | null;
    checkedBy: string | null;
    checkedAt: string | null;
  }[];
}

export interface Certificate {
  id: string;
  transferId: string;
  grossVolumeM3: number;
  netVolume15C: number;
  density: number;
  temperatureC: number;
  terminalSignatory: string | null;
  vesselSignatory: string | null;
  signedAt: string | null;
  createdAt: string;
}

export interface Variance {
  id: string;
  transferId: string;
  variancePct: number;
  category: string;
  explanation: string;
  resolvedBy: string;
  resolvedAt: string;
}

export interface Communication {
  id: string;
  transferId: string;
  userId: string;
  message: string;
  timestamp: string;
}

// ─── Records with their related records, one per API answer ────────────

export interface Page<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

export type ParcelWithProduct = Parcel & { product: Product };

export type VesselCallSummary = VesselCall & {
  berth: Berth | null;
  parcels: ParcelWithProduct[];
};

export type VesselCallDetail = VesselCall & {
  berth: Berth | null;
  parcels: (ParcelWithProduct & { transferRecords: Transfer[] })[];
};

export type TankSummary = Tank & {
  compatibleProducts: { product: Product }[];
  fillPercentage: number;
  availableCapacity: number;
};

export type TankDetail = TankSummary & { ullageReadings: UllageReading[] };

export type TankRecommendation = TankSummary & { hasCapacity: boolean; reason: string };

export type TransferSummary = Transfer & {
  parcel: (ParcelWithProduct & { vesselCall: VesselCall }) | null;
};

export type TransferDetail = Transfer & {
  parcel: (ParcelWithProduct & { vesselCall: VesselCall & { berth: Berth | null } }) | null;
  events: TimelineEvent[];
  ullageReadings: (UllageReading & { tank: Pick<Tank, "code"> })[];
  shipFigures: ShipFigure[];
  isgottChecklist: Checklist | null;
  certificate: Certificate | null;
  variance: Variance | null;
  communications: (Communication & { user: UserRef })[];
};

export type TimelineEvent = TransferEvent & { user: UserRef | null };

export type ActivityEvent = TimelineEvent & { transfer: Pick<Transfer, "id" | "transferNumber"> };

export type BerthSummary = Berth & {
  currentVessel: Pick<VesselCall, "id" | "vesselName" | "imoNumber" | "status" | "eta"> | null;
  isOccupied: boolean;
};

export type ProductSummary = Product & { _count: { tankProducts: number } };

export type TerminalSummary = Terminal & {
  _count: { tanks: number; berths: number; pipelines: number; pumps: number; valves: number };
};

export type TerminalDetail = TerminalSummary & {
  tanks: Tank[];
  berths: Berth[];
  pipelines: Pipeline[];
  pumps: Pump[];
  valves: Valve[];
};
