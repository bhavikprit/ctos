import { Router, Response } from "express";
import { TransferStatus, TransferType, VarianceCategory } from "@prisma/client";
import { z } from "zod";
import { optionalText, positiveNumber, requiredText } from "../lib/fields";
import { HttpError, refuseIf, route } from "../lib/http";
import prisma from "../lib/prisma";
import {
  CHECKLIST,
  SUMMARY,
  USER_REF,
  WITH_FACTS,
  applyStatus,
  atTerminalOf,
  changeTransfer,
  listedFor,
  loadTransfer,
  logEvent,
  moveTransfer,
  type Transaction,
  type TransferWithFacts,
} from "../lib/transferRecords";
import {
  CAN_OPERATE,
  CAN_PLAN,
  CAN_SUPERVISE,
  CAN_WRITE,
  CHECKLIST_ITEMS,
  LOCKED_MESSAGE,
  canRecordShipFigure,
  certificateFigures,
  eventNote,
  factsFrom,
  isLocked,
  positiveNumberProblem,
  readingProblem,
  reconcile,
  sameTankProblem,
  shoreFigure,
  statusWords,
  tankProblem,
  transferTankCodes,
} from "../lib/transferRules";
import { authenticate, AuthRequest, requireRole } from "../middleware/auth";

/**
 * The steps of a transfer. What is allowed at each step is decided in
 * lib/transferRules.ts, which the in-browser demo of the web app uses too.
 */
export const transferRouter = Router();

transferRouter.use(authenticate);

// Helper: generate transfer number. One at a time, or two planners could be given the same one.
async function generateTransferNumber(db: Transaction): Promise<string> {
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('transfer_number'))`;
  const year = new Date().getFullYear();
  const count = await db.transferRecord.count({
    where: {
      transferNumber: { startsWith: `TRF-${year}` },
    },
  });
  return `TRF-${year}-${String(count + 1).padStart(4, "0")}`;
}

/** Signed figures are final. */
function refuseIfCertified({ certificate }: TransferWithFacts) {
  refuseIf(
    (certificate?.terminalSignatory || certificate?.vesselSignatory) &&
      "The quantity certificate is signed, so the figures can no longer change.",
    409
  );
}

// GET /api/v1/transfers — List all transfers
transferRouter.get("/", async (req: AuthRequest, res: Response) => {
  try {
    const { page = "1", limit = "25", status, type, search } = req.query;
    const skip = (Number(page) - 1) * Number(limit);

    const where: any = listedFor(req.user!);
    if (status) where.status = status;
    if (type) where.type = type;
    if (search) {
      where.OR = [
        { transferNumber: { contains: search as string, mode: "insensitive" } },
      ];
    }

    const [data, total] = await Promise.all([
      prisma.transferRecord.findMany({
        where,
        include: {
          parcel: { include: { product: true, vesselCall: true } },
          route: true,
          _count: { select: { events: true, ullageReadings: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: Number(limit),
      }),
      prisma.transferRecord.count({ where }),
    ]);

    res.json({ data, total, page: Number(page), limit: Number(limit) });
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch transfers" });
  }
});

// GET /api/v1/transfers/:id — Get transfer detail
transferRouter.get(
  "/:id",
  route(async (req, res) => {
    const transfer = await prisma.transferRecord.findFirst({
      where: { id: req.params.id, ...atTerminalOf(req.user!) },
      include: {
        ...WITH_FACTS,
        parcel: {
          include: { product: true, vesselCall: { include: { berth: true } } },
        },
        route: true,
        events: {
          orderBy: [{ timestamp: "desc" }, { id: "desc" }],
          include: { user: USER_REF },
        },
        flowReadings: {
          orderBy: { timestamp: "desc" },
          take: 20,
        },
        shoreConnections: true,
        communications: {
          orderBy: { timestamp: "asc" },
          include: { user: USER_REF },
        },
      },
    });
    if (!transfer) throw new HttpError(404, "Transfer not found");
    res.json(transfer);
  })
);

const ENDS_MISSING = "Choose where the product comes from and where it goes.";
const NewTransfer = z.object({
  plannedVolume: positiveNumber("a planned volume"),
  sourceType: requiredText(ENDS_MISSING),
  sourceId: requiredText(ENDS_MISSING),
  destType: requiredText(ENDS_MISSING),
  destId: requiredText(ENDS_MISSING),
  type: z.nativeEnum(TransferType, { message: "Choose the type of transfer." }),
  parcelId: optionalText,
});

// POST /api/v1/transfers — Create transfer
transferRouter.post(
  "/",
  requireRole(...CAN_PLAN),
  route(async (req, res) => {
    const planned = NewTransfer.parse(req.body);
    const user = req.user!;
    const { terminalId } = user;
    if (!terminalId) throw new HttpError(400, "User must be assigned to a terminal");

    const parcel =
      planned.parcelId === null
        ? null
        : await prisma.parcel.findFirst({
            where: { id: planned.parcelId, vesselCall: { terminalId } },
            include: { product: true },
          });
    refuseIf(planned.parcelId !== null && !parcel && "Parcel not found", 404);

    refuseIf(sameTankProblem(planned));
    for (const code of transferTankCodes(planned)) {
      const tank = await prisma.tank.findUnique({
        where: { code_terminalId: { code, terminalId } },
        include: { compatibleProducts: { include: { product: true } } },
      });
      if (!tank) throw new HttpError(404, `Tank ${code} not found`);
      const role = planned.destType === "tank" && code === planned.destId ? "receiving" : "delivering";
      refuseIf(tankProblem(tank, role, planned.plannedVolume, parcel?.product), 409);
    }

    const transfer = await prisma.$transaction(async (db) => {
      const created = await db.transferRecord.create({
        data: { ...planned, terminalId, transferNumber: await generateTransferNumber(db) },
        include: SUMMARY,
      });
      const note = eventNote.created(planned.type, planned.plannedVolume, parcel?.product.name);
      await logEvent(db, created.id, "TRANSFER_CREATED", user.id, note, planned);
      return created;
    });
    res.status(201).json(transfer);
  })
);

const StatusChange = z.object({
  status: z.nativeEnum(TransferStatus, { message: "Choose a transfer status." }),
  reason: optionalText,
});

// PUT /api/v1/transfers/:id/status — Change transfer status (state machine)
transferRouter.put(
  "/:id/status",
  requireRole(...CAN_OPERATE),
  route(async (req, res) => {
    const { status, reason } = StatusChange.parse(req.body);
    const user = req.user!;
    const updated = await changeTransfer(user, req.params.id, (db, transfer) =>
      moveTransfer(db, user, transfer, status, reason)
    );
    res.json(updated);
  })
);

const EmergencyStop = z.object({ reason: requiredText("Reason is required for emergency stop") });

// POST /api/v1/transfers/:id/emergency-stop — Emergency stop
transferRouter.post(
  "/:id/emergency-stop",
  requireRole(...CAN_OPERATE),
  route(async (req, res) => {
    const { reason } = EmergencyStop.parse(req.body);
    const user = req.user!;
    const stopped = await changeTransfer(user, req.params.id, async (db, transfer) => {
      refuseIf(transfer.status !== "IN_PROGRESS" && "Emergency stop only available for in-progress transfers");
      const updated = await applyStatus(db, transfer, "PAUSED");
      await logEvent(db, transfer.id, "EMERGENCY_STOP", user.id, reason, { reason, previousStatus: transfer.status });
      return updated;
    });
    res.json(stopped);
  })
);

const FlowRate = z.object({ flowRate: positiveNumber("a flow rate"), segmentId: optionalText });

// POST /api/v1/transfers/:id/flow-rate — Record flow rate
transferRouter.post(
  "/:id/flow-rate",
  requireRole(...CAN_OPERATE),
  route(async (req, res) => {
    const { flowRate, segmentId } = FlowRate.parse(req.body);
    const user = req.user!;
    const reading = await changeTransfer(user, req.params.id, async (db, transfer) => {
      refuseIf(transfer.status !== "IN_PROGRESS" && "The flow rate can only be recorded while pumping.");
      const recorded = await db.flowReading.create({
        data: { transferId: transfer.id, pipelineSegmentId: segmentId, flowRateM3h: flowRate },
      });
      await db.transferRecord.update({ where: { id: transfer.id }, data: { flowRateM3h: flowRate } });
      const note = eventNote.flowRate(flowRate);
      await logEvent(db, transfer.id, "FLOW_RATE_CHANGE", user.id, note, { flowRate, segmentId });
      return recorded;
    });
    res.status(201).json(reading);
  })
);

// POST /api/v1/transfers/:id/ullage — Record ullage reading
transferRouter.post(
  "/:id/ullage",
  requireRole(...CAN_OPERATE),
  route(async (req, res) => {
    const { tankId, readingType, value, temperature } = req.body;
    const user = req.user!;
    const reading = await changeTransfer(user, req.params.id, async (db, transfer) => {
      const tank = await db.tank.findFirst({ where: { id: String(tankId), terminalId: transfer.terminalId } });
      if (!tank) throw new HttpError(404, "Tank not found");
      refuseIf(readingProblem(factsFrom(transfer), tank, { readingType, value, temperature }));
      refuseIfCertified(transfer);

      const recorded = await db.ullageReading.create({
        data: {
          transferId: transfer.id,
          tankId: tank.id,
          readingType,
          valueM3: value,
          temperatureC: temperature,
          observedBy: user.id,
        },
        include: { tank: { select: { code: true } } },
      });
      await db.tank.update({
        where: { id: tank.id },
        data: { currentLevelM3: value, temperatureC: temperature ?? undefined },
      });

      // The shore figure follows the readings, and so does a certificate nobody has signed yet.
      const facts = factsFrom({ ...transfer, ullageReadings: [...transfer.ullageReadings, recorded] });
      await db.transferRecord.update({
        where: { id: transfer.id },
        data: { actualVolume: shoreFigure(facts)?.volumeM3 ?? null },
      });
      if (transfer.certificate) {
        const result = certificateFigures(facts, transfer.parcel?.product);
        if (result.problem === null) {
          await db.quantityCertificate.update({ where: { id: transfer.certificate.id }, data: result.figures });
        }
      }

      const note = eventNote.reading(readingType, tank.code, value, temperature);
      await logEvent(db, transfer.id, "ULLAGE_READING", user.id, note, { tankId, readingType, value, temperature });
      return recorded;
    });
    res.status(201).json(reading);
  })
);

// GET /api/v1/transfers/:id/ullage — Get ullage readings
transferRouter.get("/:id/ullage", async (req: AuthRequest, res: Response) => {
  try {
    const readings = await prisma.ullageReading.findMany({
      where: { transferId: req.params.id },
      orderBy: { timestamp: "desc" },
    });
    res.json(readings);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch ullage readings" });
  }
});

const NewShipFigure = z.object({
  volume: positiveNumber("the ship's figure"),
  method: optionalText,
  notes: optionalText,
});

// POST /api/v1/transfers/:id/ship-figures — Record ship figure
transferRouter.post(
  "/:id/ship-figures",
  requireRole(...CAN_SUPERVISE),
  route(async (req, res) => {
    const { volume, method, notes } = NewShipFigure.parse(req.body);
    const user = req.user!;
    const figure = await changeTransfer(user, req.params.id, async (db, transfer) => {
      refuseIf(
        !canRecordShipFigure(transfer) &&
          `The ship's figure cannot be recorded while the transfer is ${statusWords(transfer.status)}.`
      );
      refuseIfCertified(transfer);
      const recorded = await db.shipFigure.create({
        data: {
          transferId: transfer.id,
          reportedBy: user.id,
          volumeM3: volume,
          method,
          notes,
          // Same clock as the end of pumping, which decides whether this figure is the final one.
          timestamp: new Date(),
        },
      });
      const note = eventNote.shipFigure(volume);
      await logEvent(db, transfer.id, "SHIP_FIGURE_RECORDED", user.id, note, { volume, method });
      return recorded;
    });
    res.status(201).json(figure);
  })
);

// GET /api/v1/transfers/:id/variance — Get running variance
transferRouter.get(
  "/:id/variance",
  route(async (req, res) => {
    const reconciliation = reconcile(factsFrom(await loadTransfer(prisma, req.user!, req.params.id)));
    const shoreVsShip = reconciliation.comparisons.find((comparison) => comparison.label === "Shore vs ship");
    res.json({
      ...reconciliation,
      varianceM3: shoreVsShip?.differenceM3 ?? 0,
      variancePct: shoreVsShip?.differencePct ?? 0,
    });
  })
);

// GET /api/v1/transfers/:id/events — Get event log
transferRouter.get("/:id/events", async (req: AuthRequest, res: Response) => {
  try {
    const events = await prisma.transferEvent.findMany({
      where: { transferId: req.params.id },
      include: { user: { select: { id: true, name: true, role: true } } },
      orderBy: { timestamp: "desc" },
    });
    res.json(events);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch events" });
  }
});

const NewMessage = z.object({ message: requiredText("Enter a message.") });

// POST /api/v1/transfers/:id/communications — Add communication
transferRouter.post(
  "/:id/communications",
  requireRole(...CAN_WRITE),
  route(async (req, res) => {
    const { message } = NewMessage.parse(req.body);
    const user = req.user!;
    const communication = await changeTransfer(user, req.params.id, async (db, transfer) => {
      refuseIf(isLocked(transfer.status) && LOCKED_MESSAGE);
      const added = await db.communication.create({
        data: { transferId: transfer.id, userId: user.id, message },
        include: { user: USER_REF },
      });
      await logEvent(db, transfer.id, "COMMUNICATION", user.id, message);
      return added;
    });
    res.status(201).json(communication);
  })
);

// GET /api/v1/transfers/:id/communications — Get communications
transferRouter.get("/:id/communications", async (req: AuthRequest, res: Response) => {
  try {
    const communications = await prisma.communication.findMany({
      where: { transferId: req.params.id },
      include: { user: { select: { id: true, name: true, role: true } } },
      orderBy: { timestamp: "asc" },
    });
    res.json(communications);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch communications" });
  }
});

// POST /api/v1/transfers/:id/isgott — Create ISGOTT checklist
transferRouter.post(
  "/:id/isgott",
  requireRole(...CAN_SUPERVISE),
  route(async (req, res) => {
    const checklist = await changeTransfer(req.user!, req.params.id, async (db, transfer) => {
      refuseIf(transfer.isgottChecklist && "ISGOTT checklist already exists for this transfer", 409);
      refuseIf(isLocked(transfer.status) && LOCKED_MESSAGE);
      const created = await db.isgottChecklist.create({
        data: { transferId: transfer.id, items: { create: CHECKLIST_ITEMS } },
        ...CHECKLIST,
      });
      if (transfer.status === "PLANNED") await applyStatus(db, transfer, "AWAITING_CHECKLIST");
      return created;
    });
    res.status(201).json(checklist);
  })
);

// GET /api/v1/transfers/:id/isgott — Get ISGOTT checklist
transferRouter.get("/:id/isgott", async (req: AuthRequest, res: Response) => {
  try {
    const checklist = await prisma.isgottChecklist.findUnique({
      where: { transferId: req.params.id },
      include: { items: { orderBy: [{ section: "asc" }, { itemNumber: "asc" }] } },
    });

    if (!checklist) {
      return res.status(404).json({ message: "Checklist not found" });
    }

    res.json(checklist);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch checklist" });
  }
});

// POST /api/v1/transfers/:id/certificate — Make the quantity certificate from the final figures
transferRouter.post(
  "/:id/certificate",
  requireRole(...CAN_SUPERVISE),
  route(async (req, res) => {
    const user = req.user!;
    const certificate = await changeTransfer(user, req.params.id, async (db, transfer) => {
      refuseIf(transfer.certificate && "This transfer already has a quantity certificate.", 409);
      const result = certificateFigures(factsFrom(transfer), transfer.parcel?.product);
      if (result.problem !== null) throw new HttpError(409, result.problem);
      const created = await db.quantityCertificate.create({ data: { transferId: transfer.id, ...result.figures } });
      const note = eventNote.certificate(created.netVolume15C);
      await logEvent(db, transfer.id, "CERTIFICATE_GENERATED", user.id, note);
      return created;
    });
    res.status(201).json(certificate);
  })
);

// POST /api/v1/transfers/:id/complete — Finish pumping, with the closing meter reading if there is a meter
transferRouter.post(
  "/:id/complete",
  requireRole(...CAN_SUPERVISE),
  route(async (req, res) => {
    const { closingMeterReading } = req.body;
    refuseIf(closingMeterReading != null && positiveNumberProblem(closingMeterReading, "a closing meter reading"));
    const user = req.user!;
    const updated = await changeTransfer(user, req.params.id, async (db, transfer) => {
      const moved = await moveTransfer(db, user, transfer, "COMPLETING", null);
      if (closingMeterReading == null) return moved;
      return db.transferRecord.update({
        where: { id: transfer.id },
        data: { actualVolume: closingMeterReading },
        include: SUMMARY,
      });
    });
    res.json(updated);
  })
);

// POST /api/v1/transfers/:id/close — Close transfer
transferRouter.post(
  "/:id/close",
  requireRole(...CAN_SUPERVISE),
  route(async (req, res) => {
    const user = req.user!;
    const closed = await changeTransfer(user, req.params.id, async (db, transfer) => {
      refuseIf(transfer.status !== "PENDING_CLOSURE" && "Transfer must be in PENDING_CLOSURE to close");
      return moveTransfer(db, user, transfer, "COMPLETED", null);
    });
    res.json(closed);
  })
);

const Explanation = z.object({
  explanation: requiredText("Explain the difference."),
  category: z.nativeEnum(VarianceCategory, { message: "Choose what caused the difference." }),
});

// POST /api/v1/transfers/:id/variance-explain — Submit variance explanation
transferRouter.post(
  "/:id/variance-explain",
  requireRole(...CAN_SUPERVISE),
  route(async (req, res) => {
    const user = req.user!;
    const variance = await changeTransfer(user, req.params.id, async (db, transfer) => {
      refuseIf(isLocked(transfer.status) && LOCKED_MESSAGE);
      const { explanation, category } = Explanation.parse(req.body);
      // The figures come from the readings on record, never from the request.
      const { bolVolume, shoreReceived, shipDischarged, worst } = reconcile(factsFrom(transfer));
      if (!worst) throw new HttpError(409, "There are no two figures to compare yet.");
      const explained = {
        bolVolume,
        shoreVolume: shoreReceived ?? 0,
        shipVolume: shipDischarged ?? 0,
        variancePct: worst.differencePct,
        category,
        explanation,
        resolvedBy: user.id,
        resolvedAt: new Date(),
      };
      const saved = await db.transferVariance.upsert({
        where: { transferId: transfer.id },
        create: { transferId: transfer.id, ...explained },
        update: explained,
      });
      await logEvent(db, transfer.id, "VARIANCE_ALERT", user.id, eventNote.explained(explanation));
      return saved;
    });
    res.json(variance);
  })
);
