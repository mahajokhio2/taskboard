import { Router } from "express";
import { prisma } from "../db.js";
import { boardAccess } from "../lib/access.js";
import { publicUser } from "../lib/serialize.js";

export const router = Router();

// GET /api/boards/:boardId/members  (the people who can be assigned to cards on this board)
router.get("/boards/:boardId/members", async (req, res) => {
  const board = await boardAccess(req.params.boardId, req.userId);
  const owner = await prisma.user.findUniqueOrThrow({ where: { id: board.ownerId }, select: publicUser });
  const members = await prisma.boardMember.findMany({ where: { boardId: board.id }, include: { user: { select: publicUser } } });
  res.json([owner, ...members.map((m) => m.user)]);
});
