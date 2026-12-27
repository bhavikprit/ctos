import { Router } from "express";
import { z } from "zod";
import { optionalText, positiveNumber, requiredText } from "../lib/fields";
import { route } from "../lib/http";
import { prisma } from "../lib/prisma";
import { CAN_MANAGE } from "../lib/transferRules";
import { authenticate, requireRole } from "../middleware/auth";

const router = Router();

router.use(authenticate);

const NAME_AND_CODE = "Enter a name and a code.";
const Named = z.object({ name: requiredText(NAME_AND_CODE), code: requiredText(NAME_AND_CODE) });

const Terminal = Named.extend({ location: optionalText, description: optionalText });
const Tank = Named.extend({
  capacityM3: positiveNumber("a capacity"),
  hlaM3: positiveNumber("the high level alarm"),
  hhlaM3: positiveNumber("the high-high level alarm"),
  tankType: optionalText,
  heated: z.boolean().default(false),
});
const Pipeline = Named.extend({
  diameterMm: positiveNumber("a diameter"),
  lengthM: positiveNumber("a length"),
  maxFlowRate: positiveNumber("a maximum flow"),
});
const Berth = Named.extend({
  maxLOA: positiveNumber("a maximum length"),
  maxDraft: positiveNumber("a maximum draft"),
});
const Pump = Named.extend({ maxFlowRate: positiveNumber("a maximum flow") });

// GET /terminals — List all terminals
router.get("/", async (_req, res) => {
  try {
    const terminals = await prisma.terminal.findMany({
      include: {
        _count: {
          select: {
            tanks: true,
            berths: true,
            pipelines: true,
            pumps: true,
            valves: true,
            users: true,
          },
        },
      },
      orderBy: { name: "asc" },
    });
    res.json(terminals);
  } catch (error) {
    console.error("Error fetching terminals:", error);
    res.status(500).json({ error: "Failed to fetch terminals" });
  }
});

// GET /terminals/:id — Get single terminal with all infrastructure
router.get("/:id", async (req, res) => {
  try {
    const terminal = await prisma.terminal.findUnique({
      where: { id: req.params.id },
      include: {
        tanks: {
          orderBy: { code: "asc" },
        },
        berths: {
          orderBy: { code: "asc" },
        },
        pipelines: {
          include: {
            segments: true,
          },
          orderBy: { code: "asc" },
        },
        pumps: {
          orderBy: { code: "asc" },
        },
        valves: {
          orderBy: { code: "asc" },
        },
        products: {
          orderBy: { name: "asc" },
        },
        _count: {
          select: {
            tanks: true,
            berths: true,
            pipelines: true,
            pumps: true,
            valves: true,
            users: true,
            vesselCalls: true,
          },
        },
      },
    });
    if (!terminal) return res.status(404).json({ error: "Terminal not found" });
    res.json(terminal);
  } catch (error) {
    console.error("Error fetching terminal:", error);
    res.status(500).json({ error: "Failed to fetch terminal" });
  }
});

// POST /terminals — Create terminal
router.post(
  "/",
  requireRole(...CAN_MANAGE),
  route(async (req, res) => {
    const terminal = await prisma.terminal.create({ data: Terminal.parse(req.body) });
    res.status(201).json(terminal);
  })
);

// PATCH /terminals/:id — Update terminal
router.patch(
  "/:id",
  requireRole(...CAN_MANAGE),
  route(async (req, res) => {
    const terminal = await prisma.terminal.update({
      where: { id: req.params.id },
      data: Terminal.partial().parse(req.body),
    });
    res.json(terminal);
  })
);

// DELETE /terminals/:id — Delete terminal
router.delete("/:id", requireRole(...CAN_MANAGE), async (req, res) => {
  try {
    await prisma.terminal.delete({ where: { id: req.params.id } });
    res.status(204).send();
  } catch (error) {
    console.error("Error deleting terminal:", error);
    res.status(500).json({ error: "Failed to delete terminal" });
  }
});

// ─── INFRASTRUCTURE MANAGEMENT ─────────────────────────────────

// POST /terminals/:id/tanks — Add tank to terminal
router.post(
  "/:id/tanks",
  requireRole(...CAN_MANAGE),
  route(async (req, res) => {
    const tank = await prisma.tank.create({ data: { ...Tank.parse(req.body), terminalId: req.params.id } });
    res.status(201).json(tank);
  })
);

// POST /terminals/:id/pipelines — Add pipeline to terminal
router.post(
  "/:id/pipelines",
  requireRole(...CAN_MANAGE),
  route(async (req, res) => {
    const pipeline = await prisma.pipeline.create({ data: { ...Pipeline.parse(req.body), terminalId: req.params.id } });
    res.status(201).json(pipeline);
  })
);

// POST /terminals/:id/berths — Add berth to terminal
router.post(
  "/:id/berths",
  requireRole(...CAN_MANAGE),
  route(async (req, res) => {
    const berth = await prisma.berth.create({ data: { ...Berth.parse(req.body), terminalId: req.params.id } });
    res.status(201).json(berth);
  })
);

// POST /terminals/:id/pumps — Add pump to terminal
router.post(
  "/:id/pumps",
  requireRole(...CAN_MANAGE),
  route(async (req, res) => {
    const pump = await prisma.pump.create({ data: { ...Pump.parse(req.body), terminalId: req.params.id } });
    res.status(201).json(pump);
  })
);

// POST /terminals/:id/valves — Add valve to terminal
router.post(
  "/:id/valves",
  requireRole(...CAN_MANAGE),
  route(async (req, res) => {
    const valve = await prisma.valve.create({ data: { ...Named.parse(req.body), terminalId: req.params.id } });
    res.status(201).json(valve);
  })
);

export { router as terminalRouter };
