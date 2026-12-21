import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { boardAccess, cardAccess } from "../lib/access.js";
import { logActivity } from "../lib/activity.js";
import { HttpError, notFound } from "../lib/errors.js";
import { parse } from "../lib/validate.js";

export const router = Router();

export const LABEL_COLORS = ["green", "yellow", "orange", "red", "purple", "blue", "sky", "pink", "gray"] as const;
const labelBody = z.object({ name: z.string().trim().max(50), color: z.enum(LABEL_COLORS) });

async function labelAccess(labelId: string, userId: string) {
  const label = await prisma.label.findUnique({ where: { id: labelId } });
  if (!label) throw notFound("Label");
  await boardAccess(label.boardId, userId);
  return label;
}

router.get("/boards/:boardId/labels", async (req, res) => {
  await boardAccess(req.params.boardId, req.userId);
  res.json(await prisma.label.findMany({ where: { boardId: req.params.boardId }, orderBy: { name: "asc" } }));
});

router.post("/boards/:boardId/labels", async (req, res) => {
  await boardAccess(req.params.boardId, req.userId);
  const body = parse(labelBody, req.body);
  res.status(201).json(await prisma.label.create({ data: { ...body, boardId: req.params.boardId } }));
});

router.patch("/labels/:labelId", async (req, res) => {
  const label = await labelAccess(req.params.labelId, req.userId);
  const body = parse(labelBody.partial(), req.body);
  res.json(await prisma.label.update({ where: { id: label.id }, data: body }));
});

router.delete("/labels/:labelId", async (req, res) => {
  const label = await labelAccess(req.params.labelId, req.userId);
  await prisma.label.delete({ where: { id: label.id } });
  res.status(204).end();
});

// Attach / detach a label: PUT or DELETE /api/cards/:cardId/labels/:labelId
router.put("/cards/:cardId/labels/:labelId", async (req, res) => {
  const card = await cardAccess(req.params.cardId, req.userId);
  const label = await labelAccess(req.params.labelId, req.userId);
  if (label.boardId !== card.boardId) throw new HttpError(400, "Label belongs to another board");
  await prisma.cardLabel.upsert({
    where: { cardId_labelId: { cardId: card.id, labelId: label.id } },
    create: { cardId: card.id, labelId: label.id },
    update: {},
  });
  await logActivity({ type: "card.labeled", message: `added label "${label.name || label.color}" to "${card.title}"`, boardId: card.boardId, cardId: card.id, userId: req.userId });
  res.status(204).end();
});

router.delete("/cards/:cardId/labels/:labelId", async (req, res) => {
  const card = await cardAccess(req.params.cardId, req.userId);
  await prisma.cardLabel.deleteMany({ where: { cardId: card.id, labelId: req.params.labelId } });
  res.status(204).end();
});
