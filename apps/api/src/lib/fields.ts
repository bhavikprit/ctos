import { z } from "zod";
import { positiveNumberProblem } from "./transferRules";

/** Fields that several requests have in common, with the message shown when one is wrong. */

export const requiredText = (message: string) => z.string({ message }).trim().min(1, message);

/** Left out or empty becomes null. */
export const optionalText = z
  .string()
  .trim()
  .nullish()
  .transform((value) => value || null);

export const positiveNumber = (what: string) =>
  z.custom<number>((value) => positiveNumberProblem(value, what) === null, `Enter ${what} above zero.`);
