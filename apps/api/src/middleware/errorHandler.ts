import { Request, Response, NextFunction } from "express";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import { HttpError } from "../lib/http";

export function errorHandler(err: Error, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ message: err.message });
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      message: err.issues[0]?.message ?? "Validation error",
      errors: err.issues,
    });
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
    return res.status(409).json({ message: "That code or number is already in use." });
  }

  // The record itself is gone, or something it belongs to.
  if (err instanceof Prisma.PrismaClientKnownRequestError && ["P2025", "P2003"].includes(err.code)) {
    return res.status(404).json({ message: "Not found" });
  }

  console.error("Error:", err.message);
  console.error(err.stack);

  if (err.name === "PrismaClientKnownRequestError") {
    return res.status(400).json({
      message: "Database error",
      detail: err.message,
    });
  }

  res.status(500).json({
    message: process.env.NODE_ENV === "production"
      ? "Internal server error"
      : err.message,
  });
}
