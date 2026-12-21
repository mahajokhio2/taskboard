import { Router } from "express";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../db.js";
import { boardAccess } from "../lib/access.js";
import { logActivity } from "../lib/activity.js";
import { HttpError, forbidden } from "../lib/errors.js";
import { cardInclude, publicUser, serializeCard } from "../lib/serialize.js";
import { parse, title } from "../lib/validate.js";

export const router = Router();

const DEFAULT_LABELS = [
  { name: "Urgent", color: "red" },
  { name: "Feature", color: "green" },
  { name: "Bug", color: "orange" },
  { name: "Design", color: "purple" },
];

// List the boards the user owns or is a member of. ?archived=true shows archived ones instead.
router.get("/", async (req, res) => {
  const archived = req.query.archived === "true";
  const boards = await prisma.board.findMany({
    where: { archived, OR: [{ ownerId: req.userId }, { members: { some: { userId: req.userId } } }] },
    orderBy: { createdAt: "desc" },
    include: { lists: { select: { _count: { select: { cards: true } } } } },
  });
  // Each tile shows "N lists · N cards".
  res.json(
    boards.map(({ lists, ...b }) => ({
      ...b,
      listCount: lists.length,
      cardCount: lists.reduce((sum, l) => sum + l._count.cards, 0),
    })),
  );
});

router.post("/", async (req, res) => {
  const body = parse(z.object({ title }), req.body);
  const board = await prisma.$transaction(async (tx) => {
    const created = await tx.board.create({
      data: { title: body.title, ownerId: req.userId, labels: { create: DEFAULT_LABELS } },
    });
    await logActivity({ type: "board.created", message: `created board "${created.title}"`, boardId: created.id, userId: req.userId }, tx);
    return created;
  });
  res.status(201).json(board);
});

// The whole board in one request: lists, their cards, labels and members.
router.get("/:boardId", async (req, res) => {
  await boardAccess(req.params.boardId, req.userId);
  const board = await prisma.board.findUniqueOrThrow({
    where: { id: req.params.boardId },
    include: {
      owner: { select: publicUser },
      members: { include: { user: { select: publicUser } } },
      labels: { orderBy: { name: "asc" } },
      lists: { orderBy: { position: "asc" }, include: { cards: { orderBy: { position: "asc" }, include: cardInclude } } },
    },
  });
  res.json({
    ...board,
    members: [board.owner, ...board.members.map((m) => m.user)],
    lists: board.lists.map((l) => ({ ...l, cards: l.cards.map(serializeCard) })),
  });
});

router.patch("/:boardId", async (req, res) => {
  await boardAccess(req.params.boardId, req.userId);
  const body = parse(z.object({ title: title.optional(), archived: z.boolean().optional() }), req.body);
  const board = await prisma.board.update({ where: { id: req.params.boardId }, data: body });
  if (body.archived !== undefined) {
    const verb = body.archived ? "archived" : "restored";
    await logActivity({ type: `board.${verb}`, message: `${verb} the board`, boardId: board.id, userId: req.userId });
  } else if (body.title) {
    await logActivity({ type: "board.renamed", message: `renamed the board to "${board.title}"`, boardId: board.id, userId: req.userId });
  }
  res.json(board);
});

// Only the owner can delete a board.
router.delete("/:boardId", async (req, res) => {
  const board = await boardAccess(req.params.boardId, req.userId);
  if (board.ownerId !== req.userId) throw forbidden("Only the board owner can delete it");
  await prisma.board.delete({ where: { id: board.id } });
  res.status(204).end();
});

// Invite an existing user to the board by email.
router.post("/:boardId/members", async (req, res) => {
  const board = await boardAccess(req.params.boardId, req.userId);
  const { email } = parse(z.object({ email: z.email().trim().toLowerCase() }), req.body);
  const user = await prisma.user.findUnique({ where: { email }, select: publicUser });
  if (!user) throw new HttpError(404, "No user with that email. Ask them to sign up first.");
  if (user.id === board.ownerId) throw new HttpError(409, "That user owns this board");
  await prisma.boardMember.upsert({
    where: { boardId_userId: { boardId: board.id, userId: user.id } },
    create: { boardId: board.id, userId: user.id },
    update: {},
  });
  await logActivity({ type: "board.member_added", message: `added ${user.name} to the board`, boardId: board.id, userId: req.userId });
  res.status(201).json(user);
});

router.delete("/:boardId/members/:userId", async (req, res) => {
  const board = await boardAccess(req.params.boardId, req.userId);
  // Owners can remove anyone; members can remove themselves (leave the board).
  if (board.ownerId !== req.userId && req.params.userId !== req.userId) throw forbidden();
  await prisma.$transaction([
    prisma.cardAssignee.deleteMany({ where: { userId: req.params.userId, card: { list: { boardId: board.id } } } }),
    prisma.boardMember.deleteMany({ where: { boardId: board.id, userId: req.params.userId } }),
  ]);
  res.status(204).end();
});

router.get("/:boardId/activity", async (req, res) => {
  await boardAccess(req.params.boardId, req.userId);
  const activity = await prisma.activity.findMany({
    where: { boardId: req.params.boardId },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { user: { select: publicUser } },
  });
  res.json(activity);
});

// Server-side search. Filters combine (AND). due: overdue | week | none.
router.get("/:boardId/cards", async (req, res) => {
  await boardAccess(req.params.boardId, req.userId);
  const q = parse(
    z.object({
      q: z.string().trim().max(200).optional(),
      labelId: z.string().optional(),
      assigneeId: z.string().optional(),
      due: z.enum(["overdue", "week", "none"]).optional(),
    }),
    req.query,
  );
  const now = new Date();
  const inAWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const where: Prisma.CardWhereInput = { list: { boardId: req.params.boardId } };
  if (q.q) where.title = { contains: q.q, mode: "insensitive" };
  if (q.labelId) where.labels = { some: { labelId: q.labelId } };
  if (q.assigneeId) where.assignees = { some: { userId: q.assigneeId } };
  if (q.due === "overdue") where.dueDate = { lt: now };
  if (q.due === "week") where.dueDate = { gte: now, lte: inAWeek };
  if (q.due === "none") where.dueDate = null;
  const cards = await prisma.card.findMany({ where, include: cardInclude, orderBy: [{ listId: "asc" }, { position: "asc" }] });
  res.json(cards.map(serializeCard));
});
