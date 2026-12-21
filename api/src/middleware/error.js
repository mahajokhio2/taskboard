import { Prisma } from "@prisma/client";
import { HttpError } from "../lib/errors.js";

export function notFoundHandler(_req, res) {
  res.status(404).json({ error: "Route not found" });
}

/** Turns any thrown error into a JSON response. Unknown errors become a generic 500 (details stay in the logs). */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, details: err.details });
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2025") return res.status(404).json({ error: "Resource not found" });
    if (err.code === "P2002") return res.status(409).json({ error: "Already exists" });
  }
  if (err?.type === "entity.parse.failed") return res.status(400).json({ error: "Malformed JSON body" });
  if (err?.type === "entity.too.large") return res.status(413).json({ error: "Request body too large" });

  console.error(err);
  res.status(500).json({ error: "Internal server error" });
}
