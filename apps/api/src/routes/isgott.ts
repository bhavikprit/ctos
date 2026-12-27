import { Router } from "express";
import prisma from "../lib/prisma";
import { HttpError, refuseIf, route } from "../lib/http";
import {
  CHECKLIST,
  changeTransfer,
  logEvent,
  signature,
  type Transaction,
  type TransferWithFacts,
  type User,
} from "../lib/transferRecords";
import { CAN_SUPERVISE, checklistAnswerProblem, eventNote, isSigned, unansweredItems } from "../lib/transferRules";
import { authenticate, requireRole } from "../middleware/auth";

export const isgottRouter = Router();

isgottRouter.use(authenticate);

type Checklist = NonNullable<TransferWithFacts["isgottChecklist"]>;

/** Holds on to the transfer meanwhile, so an answer cannot change while someone signs. */
async function changeChecklist<T>(
  user: User,
  id: string,
  change: (db: Transaction, checklist: Checklist) => Promise<T>
): Promise<T> {
  const found = await prisma.isgottChecklist.findUnique({ where: { id }, select: { transferId: true } });
  if (!found) throw new HttpError(404, "Checklist not found");
  return changeTransfer(user, found.transferId, (db, transfer) => change(db, transfer.isgottChecklist!));
}

// PUT /api/v1/isgott/:id/items/:itemId — Answer one item
isgottRouter.put(
  "/:id/items/:itemId",
  requireRole(...CAN_SUPERVISE),
  route(async (req, res) => {
    const { status, comment } = req.body;
    const user = req.user!;

    const answered = await changeChecklist(user, req.params.id, async (db, checklist) => {
      const item = checklist.items.find((entry) => entry.id === req.params.itemId);
      if (!item) throw new HttpError(404, "Checklist item not found");
      refuseIf(isSigned(checklist) && "The checklist is signed, so its answers can no longer change.", 409);
      refuseIf(checklistAnswerProblem(status, comment));

      const updated = await db.isgottChecklistItem.update({
        where: { id: item.id },
        data: {
          status,
          comment: typeof comment === "string" ? comment.trim() || null : null,
          checkedBy: user.id,
          checkedAt: new Date(),
        },
      });
      const items = checklist.items.map((entry) => (entry.id === item.id ? updated : entry));
      if (!checklist.completedAt && unansweredItems({ items }) === 0) {
        await db.isgottChecklist.update({ where: { id: checklist.id }, data: { completedAt: new Date() } });
        await logEvent(db, checklist.transferId, "CHECKLIST_COMPLETED", user.id, eventNote.checklistAnswered());
      }
      return updated;
    });
    res.json(answered);
  })
);

// POST /api/v1/isgott/:id/sign — Sign for the terminal or for the vessel
isgottRouter.post(
  "/:id/sign",
  requireRole(...CAN_SUPERVISE),
  route(async (req, res) => {
    const user = req.user!;
    const { party, name } = signature(user, req.body);

    const signed = await changeChecklist(user, req.params.id, async (db, checklist) => {
      const open = unansweredItems(checklist);
      refuseIf(open > 0 && `Answer all items before signing. ${open} still open.`, 409);
      refuseIf(checklist[`${party}SignedAt`] && `The ${party} has already signed.`, 409);
      const updated = await db.isgottChecklist.update({
        where: { id: checklist.id },
        data: { [`${party}Signatory`]: name, [`${party}SignedAt`]: new Date() },
        ...CHECKLIST,
      });
      await logEvent(db, checklist.transferId, "CHECKLIST_SIGNED", user.id, eventNote.signed(party, name));
      return updated;
    });
    res.json(signed);
  })
);
