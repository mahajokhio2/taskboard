import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { boardAccess, listAccess } from "../lib/access.js";
import { logActivity } from "../lib/activity.js";
import { reorder } from "../lib/position.js";
import { parse, position, title } from "../lib/validate.js";

export const router = Router();

// POST /api/boards/:boardId/lists  (new lists go at the end)
router.post("/boards/:boardId/lists", async (req, res) => {
  const board = await boardAccess(req.params.boardId, req.userId);
  const body = parse(z.object({ title }), req.body);
  const count = await prisma.list.count({ where: { boardId: board.id } });
  const list = await prisma.list.create({ data: { title: body.title, boardId: board.id, position: count } });
  await logActivity({ type: "list.created", message: `added list "${list.title}"`, boardId: board.id, userId: req.userId });
  res.status(201).json({ ...list, cards: [] });
});

// PATCH /api/lists/:listId  { title?, position? }  (position = new index on the board)
router.patch("/lists/:listId", async (req, res) => {
  const list = await listAccess(req.params.listId, req.userId);
  const body = parse(z.object({ title: title.optional(), position: position.optional() }), req.body);

  const updated = await prisma.$transaction(async (tx) => {
    if (body.position !== undefined) {
      const siblings = await tx.list.findMany({ where: { boardId: list.boardId }, orderBy: { position: "asc" }, select: { id: true } });
      const order = reorder(siblings.map((s) => s.id), list.id, body.position);
      await Promise.all(order.map((id, index) => tx.list.update({ where: { id }, data: { position: index } })));
    }
    if (body.title && body.title !== list.title) {
      await logActivity({ type: "list.renamed", message: `renamed list "${list.title}" to "${body.title}"`, boardId: list.boardId, userId: req.userId }, tx);
    }
    return tx.list.update({ where: { id: list.id }, data: body.title ? { title: body.title } : {} });
  });
  res.json(updated);
});

router.delete("/lists/:listId", async (req, res) => {
  const list = await listAccess(req.params.listId, req.userId);
  await prisma.$transaction(async (tx) => {
    await tx.list.delete({ where: { id: list.id } });
    // Close the gap so positions stay 0, 1, 2...
    const rest = await tx.list.findMany({ where: { boardId: list.boardId }, orderBy: { position: "asc" }, select: { id: true } });
    await Promise.all(rest.map((l, index) => tx.list.update({ where: { id: l.id }, data: { position: index } })));
    await logActivity({ type: "list.deleted", message: `deleted list "${list.title}"`, boardId: list.boardId, userId: req.userId }, tx);
  });
  res.status(204).end();
});
