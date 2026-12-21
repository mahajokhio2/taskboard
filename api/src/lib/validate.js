import { z } from "zod";
import { HttpError } from "./errors.js";

/** Check `data` against a Zod schema. Returns the cleaned data, or throws a 400 listing what is wrong. */
export function parse(schema, data) {
  const result = schema.safeParse(data ?? {});
  if (!result.success) {
    throw new HttpError(400, "Validation failed", z.flattenError(result.error).fieldErrors);
  }
  return result.data;
}

export const title = z.string().trim().min(1, "Required").max(200);
export const position = z.number().int().min(0);
