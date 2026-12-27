import { NextFunction, Response } from "express";
import { AuthRequest } from "../middleware/auth";

/** A refusal, with the message the user gets to see. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

/** Refuses the request when a rule gave a reason to. */
export function refuseIf(problem: string | null | undefined | false, status = 400) {
  if (problem) throw new HttpError(status, problem);
}

/** Passes whatever goes wrong in a route to the error handler, which picks the status code and message. */
export function route(handler: (req: AuthRequest, res: Response) => Promise<unknown>) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      await handler(req, res);
    } catch (error) {
      next(error);
    }
  };
}
