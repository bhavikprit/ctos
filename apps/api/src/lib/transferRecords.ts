import { EventType, Prisma, TransferStatus } from "@prisma/client";
import { AuthRequest } from "../middleware/auth";
import { HttpError, refuseIf } from "./http";
import prisma from "./prisma";
import {
  STATUS_EFFECTS,
  VALID_TRANSITIONS,
  factsFrom,
  moveEvent,
  reasonProblem,
  rolesForMove,
  transferTankCodes,
  transitionBlocker,
  type SigningParty,
} from "./transferRules";

/**
 * Reading and changing transfers in the database. What is allowed is decided
 * in transferRules.ts.
 */

export type User = NonNullable<AuthRequest["user"]>;
export type Transaction = Prisma.TransactionClient;

export const USER_REF = { select: { id: true, name: true, role: true } };

/** What a list of transfers shows. */
export const SUMMARY = {
  parcel: { include: { product: true, vesselCall: true } },
} satisfies Prisma.TransferRecordInclude;

export const CHECKLIST = {
  include: { items: { orderBy: [{ section: "asc" }, { itemNumber: "asc" }] } },
} satisfies Prisma.IsgottChecklistDefaultArgs;

/** Everything the rules look at. */
export const WITH_FACTS = {
  parcel: { include: { product: true } },
  isgottChecklist: CHECKLIST,
  ullageReadings: { include: { tank: { select: { code: true } } }, orderBy: { timestamp: "desc" } },
  shipFigures: { orderBy: { timestamp: "desc" } },
  certificate: true,
  variance: true,
} satisfies Prisma.TransferRecordInclude;

export type TransferWithFacts = Prisma.TransferRecordGetPayload<{ include: typeof WITH_FACTS }>;

/** Users only reach the transfers of the terminal they work at. */
export function atTerminalOf(user: User) {
  return user.terminalId ? { terminalId: user.terminalId } : {};
}

/** Field operators only find the transfers they have worked on in lists. */
export function listedFor(user: User): Prisma.TransferRecordWhereInput {
  return {
    ...atTerminalOf(user),
    ...(user.role === "FIELD_OPERATOR" && { events: { some: { userId: user.id } } }),
  };
}

export async function loadTransfer(db: Transaction, user: User, id: string): Promise<TransferWithFacts> {
  const transfer = await db.transferRecord.findFirst({ where: { id, ...atTerminalOf(user) }, include: WITH_FACTS });
  if (!transfer) throw new HttpError(404, "Transfer not found");
  return transfer;
}

/**
 * Runs one change on a transfer. A second request for the same transfer waits
 * until the first is done, so every change is checked against the latest state.
 */
export function changeTransfer<T>(
  user: User,
  id: string,
  change: (db: Transaction, transfer: TransferWithFacts) => Promise<T>
): Promise<T> {
  return prisma.$transaction(async (db) => {
    await db.$queryRaw`SELECT id FROM transfer_records WHERE id = ${id} FOR UPDATE`;
    return change(db, await loadTransfer(db, user, id));
  });
}

/** Adds to the event log. Events are never changed or deleted. */
export async function logEvent(
  db: Transaction,
  transferId: string,
  eventType: EventType,
  userId: string,
  notes: string | null,
  value?: object
) {
  await db.transferEvent.create({
    data: { transferId, eventType, userId, notes, value: value && JSON.stringify(value) },
  });
}

/** Sets a new status, along with what it means for the tanks, the parcel and the ship's visit. */
export async function applyStatus(db: Transaction, transfer: TransferWithFacts, status: TransferStatus) {
  const effects = STATUS_EFFECTS[status];
  if (effects) {
    await db.tank.updateMany({
      where: { terminalId: transfer.terminalId, code: { in: transferTankCodes(transfer) } },
      data: { status: effects.tanks },
    });
  }
  if (effects && transfer.parcel) {
    await db.parcel.update({
      where: { id: transfer.parcel.id },
      data: { status: effects.parcel, ...(effects.parcel === "NOMINATED" && { allocatedTankId: null }) },
    });
    if (effects.vesselCall) {
      await db.vesselCall.update({
        where: { id: transfer.parcel.vesselCallId },
        data: { status: effects.vesselCall },
      });
    }
  }

  const isOver = status === "COMPLETING" || status === "COMPLETED" || status === "TERMINATED";
  return db.transferRecord.update({
    where: { id: transfer.id },
    data: {
      status,
      ...(status === "IN_PROGRESS" ? { startTime: transfer.startTime ?? new Date() } : { flowRateM3h: 0 }),
      ...(isOver && { endTime: transfer.endTime ?? new Date() }),
    },
    include: SUMMARY,
  });
}

/** Moves a transfer to its next status, if the rules allow it, and logs the step. */
export async function moveTransfer(
  db: Transaction,
  user: User,
  transfer: TransferWithFacts,
  next: TransferStatus,
  reason: string | null
) {
  const from = transfer.status;
  const allowed = VALID_TRANSITIONS[from];
  refuseIf(
    !allowed.includes(next) &&
      `Invalid status transition: ${from} → ${next}. Allowed: ${allowed.join(", ") || "none"}`
  );
  const roles = rolesForMove(from, next);
  refuseIf(!roles.includes(user.role) && `Access denied. Required roles: ${roles.join(", ")}`, 403);
  refuseIf(reasonProblem(from, next, reason));
  refuseIf(transitionBlocker(factsFrom(transfer), next), 409);

  const updated = await applyStatus(db, transfer, next);
  const event = moveEvent(from, next, reason);
  if (event) await logEvent(db, transfer.id, event.eventType, user.id, event.notes);
  return updated;
}

/** The terminal signs as the person logged in, the vessel's officer gives a name. */
export function signature(user: User, body: { party?: unknown; name?: unknown }): { party: SigningParty; name: string } {
  if (body.party === "terminal") return { party: "terminal", name: user.name };
  if (body.party !== "vessel") throw new HttpError(400, "Choose who is signing: the terminal or the vessel.");
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) throw new HttpError(400, "Enter the name of the ship's officer.");
  return { party: "vessel", name };
}
