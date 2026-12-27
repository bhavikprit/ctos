import { Router } from "express";
import prisma from "../lib/prisma";
import { route } from "../lib/http";
import { USER_REF, listedFor } from "../lib/transferRecords";
import { authenticate } from "../middleware/auth";

export const activityRouter = Router();

activityRouter.use(authenticate);

const MOST_AT_ONCE = 500;

// GET /api/v1/activity — Latest events across all transfers
activityRouter.get(
  "/",
  route(async (req, res) => {
    const wanted = Number(req.query.limit);
    const events = await prisma.transferEvent.findMany({
      where: { transfer: listedFor(req.user!) },
      include: { user: USER_REF, transfer: { select: { id: true, transferNumber: true } } },
      orderBy: [{ timestamp: "desc" }, { id: "desc" }],
      take: wanted > 0 ? Math.min(Math.floor(wanted), MOST_AT_ONCE) : 50,
    });
    res.json(events);
  })
);
