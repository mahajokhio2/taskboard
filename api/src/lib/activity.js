import { prisma } from "../db.js";

/**
 * Record a change in the activity history. Pass `db` when inside a transaction
 * so the history row is saved (or rolled back) together with the change itself.
 */
export function logActivity({ type, message, boardId, userId, cardId = null }, db = prisma) {
  return db.activity.create({ data: { type, message, boardId, userId, cardId } });
}
