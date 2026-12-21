import type { Prisma } from "@prisma/client";
import { prisma } from "../db.js";

/** Either the normal database client or the client inside a transaction. */
export type Db = typeof prisma | Prisma.TransactionClient;

interface ActivityInput {
  type: string;
  message: string;
  boardId: string;
  userId: string;
  cardId?: string | null;
}

/**
 * Record a change in the activity history. Pass `db` when inside a transaction
 * so the history row is saved (or rolled back) together with the change itself.
 */
export function logActivity({ type, message, boardId, userId, cardId = null }: ActivityInput, db: Db = prisma) {
  return db.activity.create({ data: { type, message, boardId, userId, cardId } });
}
