import { Router } from "express";
import prisma from "../lib/prisma";
import { HttpError, refuseIf, route } from "../lib/http";
import { changeTransfer, logEvent, signature } from "../lib/transferRecords";
import { CAN_SUPERVISE, eventNote } from "../lib/transferRules";
import { authenticate, requireRole } from "../middleware/auth";

export const certificateRouter = Router();

certificateRouter.use(authenticate);

// POST /api/v1/certificates/:id/sign — Sign for the terminal or for the vessel
certificateRouter.post(
  "/:id/sign",
  requireRole(...CAN_SUPERVISE),
  route(async (req, res) => {
    const user = req.user!;
    const { party, name } = signature(user, req.body);
    const found = await prisma.quantityCertificate.findUnique({
      where: { id: req.params.id },
      select: { transferId: true },
    });
    if (!found) throw new HttpError(404, "Certificate not found");

    const signed = await changeTransfer(user, found.transferId, async (db, transfer) => {
      const certificate = transfer.certificate!;
      refuseIf(certificate[`${party}Signatory`] && `The ${party} has already signed.`, 409);
      const otherHasSigned = party === "terminal" ? certificate.vesselSignatory : certificate.terminalSignatory;
      const updated = await db.quantityCertificate.update({
        where: { id: certificate.id },
        data: { [`${party}Signatory`]: name, ...(otherHasSigned && { signedAt: new Date() }) },
      });
      await logEvent(db, transfer.id, "CERTIFICATE_SIGNED", user.id, eventNote.signed(party, name));
      return updated;
    });
    res.json(signed);
  })
);
