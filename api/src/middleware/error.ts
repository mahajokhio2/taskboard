import type { NextFunction, Request, Response } from "express";
import { Prisma } from "@prisma/client";
import { HttpError } from "../lib/errors.js";

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({ error: "Route not found" });
}

/** Turns any thrown error into a JSON response. Unknown errors become a generic 500 (details stay in the logs). */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message, details: err.details });
    return;
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2025") return void res.status(404).json({ error: "Resource not found" });
    if (err.code === "P2002") return void res.status(409).json({ error: "Already exists" });
  }
  // Errors from express.json() when the body is not valid JSON or too big.
  const type = (err as { type?: string } | null)?.type;
  if (type === "entity.parse.failed") return void res.status(400).json({ error: "Malformed JSON body" });
  if (type === "entity.too.large") return void res.status(413).json({ error: "Request body too large" });

  console.error(err);
  res.status(500).json({ error: "Internal server error" });
}
