import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { cardAccess } from "../lib/access.js";
import { logActivity } from "../lib/activity.js";
import { notFound } from "../lib/errors.js";
import { parse, title } from "../lib/validate.js";

export const router = Router();

async function checklistAccess(checklistId: string, userId: string) {
  const checklist = await prisma.checklist.findUnique({ where: { id: checklistId } });
  if (!checklist) throw notFound("Checklist");
  const card = await cardAccess(checklist.cardId, userId);
  return { checklist, card };
}

async function itemAccess(itemId: string, userId: string) {
  const item = await prisma.checklistItem.findUnique({ where: { id: itemId } });
  if (!item) throw notFound("Checklist item");
  const { card } = await checklistAccess(item.checklistId, userId);
  return { item, card };
}

router.post("/cards/:cardId/checklists", async (req, res) => {
  const card = await cardAccess(req.params.cardId, req.userId);
  const body = parse(z.object({ title }), req.body);
  const count = await prisma.checklist.count({ where: { cardId: card.id } });
  const checklist = await prisma.checklist.create({ data: { title: body.title, cardId: card.id, position: count }, include: { items: true } });
  await logActivity({ type: "checklist.added", message: `added checklist "${checklist.title}" to "${card.title}"`, boardId: card.boardId, cardId: card.id, userId: req.userId });
  res.status(201).json(checklist);
});

router.patch("/checklists/:checklistId", async (req, res) => {
  const { checklist } = await checklistAccess(req.params.checklistId, req.userId);
  const body = parse(z.object({ title }), req.body);
  res.json(await prisma.checklist.update({ where: { id: checklist.id }, data: body, include: { items: { orderBy: { position: "asc" } } } }));
});

router.delete("/checklists/:checklistId", async (req, res) => {
  const { checklist } = await checklistAccess(req.params.checklistId, req.userId);
  await prisma.checklist.delete({ where: { id: checklist.id } });
  res.status(204).end();
});

router.post("/checklists/:checklistId/items", async (req, res) => {
  const { checklist } = await checklistAccess(req.params.checklistId, req.userId);
  const body = parse(z.object({ text: z.string().trim().min(1, "Required").max(500) }), req.body);
  const count = await prisma.checklistItem.count({ where: { checklistId: checklist.id } });
  res.status(201).json(await prisma.checklistItem.create({ data: { text: body.text, checklistId: checklist.id, position: count } }));
});

router.patch("/checklist-items/:itemId", async (req, res) => {
  const { item, card } = await itemAccess(req.params.itemId, req.userId);
  const body = parse(z.object({ text: z.string().trim().min(1).max(500).optional(), done: z.boolean().optional() }), req.body);
  const updated = await prisma.checklistItem.update({ where: { id: item.id }, data: body });
  if (body.done !== undefined && body.done !== item.done) {
    await logActivity({
      type: body.done ? "checklist.completed" : "checklist.reopened",
      message: `${body.done ? "completed" : "unchecked"} "${item.text}" on "${card.title}"`,
      boardId: card.boardId,
      cardId: card.id,
      userId: req.userId,
    });
  }
  res.json(updated);
});

router.delete("/checklist-items/:itemId", async (req, res) => {
  const { item } = await itemAccess(req.params.itemId, req.userId);
  await prisma.checklistItem.delete({ where: { id: item.id } });
  res.status(204).end();
});
