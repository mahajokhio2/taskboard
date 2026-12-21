import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { boardUserIds, cardAccess, listAccess } from "../lib/access.js";
import { logActivity } from "../lib/activity.js";
import { HttpError } from "../lib/errors.js";
import { reorder } from "../lib/position.js";
import { cardInclude, publicUser, serializeCard } from "../lib/serialize.js";
import { parse, position, title } from "../lib/validate.js";

export const router = Router();

const dueDate = z.iso.datetime({ offset: true }).or(z.iso.date()).nullable();

// POST /api/lists/:listId/cards  (new cards go at the bottom of the list)
router.post("/lists/:listId/cards", async (req, res) => {
  const list = await listAccess(req.params.listId, req.userId);
  const body = parse(z.object({ title, description: z.string().max(10000).optional(), dueDate: dueDate.optional() }), req.body);
  const count = await prisma.card.count({ where: { listId: list.id } });
  const card = await prisma.card.create({
    data: { ...body, dueDate: body.dueDate ? new Date(body.dueDate) : null, listId: list.id, position: count },
    include: cardInclude,
  });
  await logActivity({ type: "card.created", message: `added "${card.title}" to ${list.title}`, boardId: list.boardId, cardId: card.id, userId: req.userId });
  res.status(201).json(serializeCard(card));
});

// Full card details for the card dialog: comments, checklists with items, and its history.
router.get("/cards/:cardId", async (req, res) => {
  await cardAccess(req.params.cardId, req.userId);
  const card = await prisma.card.findUniqueOrThrow({
    where: { id: req.params.cardId },
    include: {
      ...cardInclude,
      list: { select: { id: true, title: true, boardId: true } },
      comments: { orderBy: { createdAt: "asc" }, include: { author: { select: publicUser } } },
      checklists: { orderBy: { position: "asc" }, include: { items: { orderBy: { position: "asc" } } } },
      activities: { orderBy: { createdAt: "desc" }, take: 50, include: { user: { select: publicUser } } },
    },
  });
  res.json({
    ...serializeCard(card),
    list: card.list,
    comments: card.comments,
    checklists: card.checklists,
    activity: card.activities,
  });
});

// PATCH /api/cards/:cardId  { title?, description?, dueDate? }
router.patch("/cards/:cardId", async (req, res) => {
  const card = await cardAccess(req.params.cardId, req.userId);
  const body = parse(
    z.object({ title: title.optional(), description: z.string().max(10000).optional(), dueDate: dueDate.optional() }),
    req.body,
  );
  // The API receives dates as text ("2027-01-15"); the database stores a real Date.
  const newDueDate = body.dueDate ? new Date(body.dueDate) : null;
  const data = { ...body, dueDate: body.dueDate === undefined ? undefined : newDueDate };
  const updated = await prisma.card.update({ where: { id: card.id }, data, include: cardInclude });

  const changes: string[] = [];
  if (body.title && body.title !== card.title) changes.push(`renamed "${card.title}" to "${body.title}"`);
  if (body.description !== undefined && body.description !== card.description) changes.push(`updated the description of "${updated.title}"`);
  if (body.dueDate !== undefined) {
    changes.push(newDueDate ? `set the due date of "${updated.title}" to ${newDueDate.toISOString().slice(0, 10)}` : `removed the due date of "${updated.title}"`);
  }
  for (const message of changes) {
    await logActivity({ type: "card.updated", message, boardId: card.boardId, cardId: card.id, userId: req.userId });
  }
  res.json(serializeCard(updated));
});

// POST /api/cards/:cardId/move  { listId, position }  (drag and drop: same list or another list on the board)
router.post("/cards/:cardId/move", async (req, res) => {
  const card = await cardAccess(req.params.cardId, req.userId);
  const body = parse(z.object({ listId: z.string().min(1), position }), req.body);
  const target = await listAccess(body.listId, req.userId);
  if (target.boardId !== card.boardId) throw new HttpError(400, "Cards can only move within their board");

  const moved = await prisma.$transaction(async (tx) => {
    // Rewrite positions in the destination list with the card inserted at its new index.
    const targetCards = await tx.card.findMany({ where: { listId: target.id }, orderBy: { position: "asc" }, select: { id: true } });
    const order = reorder(targetCards.map((c) => c.id), card.id, body.position);
    await Promise.all(order.map((id, index) => tx.card.update({ where: { id }, data: { position: index, listId: target.id } })));

    // If it left another list, close the gap there.
    if (card.listId !== target.id) {
      const sourceCards = await tx.card.findMany({ where: { listId: card.listId }, orderBy: { position: "asc" }, select: { id: true } });
      await Promise.all(sourceCards.map((c, index) => tx.card.update({ where: { id: c.id }, data: { position: index } })));
      await logActivity(
        { type: "card.moved", message: `moved "${card.title}" from ${card.list.title} to ${target.title}`, boardId: card.boardId, cardId: card.id, userId: req.userId },
        tx,
      );
    }
    return tx.card.findUniqueOrThrow({ where: { id: card.id }, include: cardInclude });
  });
  res.json(serializeCard(moved));
});

router.delete("/cards/:cardId", async (req, res) => {
  const card = await cardAccess(req.params.cardId, req.userId);
  await prisma.$transaction(async (tx) => {
    await tx.card.delete({ where: { id: card.id } });
    const rest = await tx.card.findMany({ where: { listId: card.listId }, orderBy: { position: "asc" }, select: { id: true } });
    await Promise.all(rest.map((c, index) => tx.card.update({ where: { id: c.id }, data: { position: index } })));
    await logActivity({ type: "card.deleted", message: `deleted "${card.title}" from ${card.list.title}`, boardId: card.boardId, userId: req.userId }, tx);
  });
  res.status(204).end();
});

// Assign / unassign a board member: PUT or DELETE /api/cards/:cardId/assignees/:userId
router.put("/cards/:cardId/assignees/:userId", async (req, res) => {
  const card = await cardAccess(req.params.cardId, req.userId);
  if (!(await boardUserIds(card.boardId)).has(req.params.userId)) throw new HttpError(400, "Only board members can be assigned");
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.params.userId }, select: publicUser });
  await prisma.cardAssignee.upsert({
    where: { cardId_userId: { cardId: card.id, userId: user.id } },
    create: { cardId: card.id, userId: user.id },
    update: {},
  });
  await logActivity({ type: "card.assigned", message: `assigned ${user.name} to "${card.title}"`, boardId: card.boardId, cardId: card.id, userId: req.userId });
  res.status(204).end();
});

router.delete("/cards/:cardId/assignees/:userId", async (req, res) => {
  const card = await cardAccess(req.params.cardId, req.userId);
  const { count } = await prisma.cardAssignee.deleteMany({ where: { cardId: card.id, userId: req.params.userId } });
  if (count) {
    const user = await prisma.user.findUnique({ where: { id: req.params.userId }, select: { name: true } });
    await logActivity({ type: "card.unassigned", message: `unassigned ${user?.name ?? "a user"} from "${card.title}"`, boardId: card.boardId, cardId: card.id, userId: req.userId });
  }
  res.status(204).end();
});
