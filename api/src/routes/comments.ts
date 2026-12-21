import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { cardAccess } from "../lib/access.js";
import { logActivity } from "../lib/activity.js";
import { forbidden, notFound } from "../lib/errors.js";
import { publicUser } from "../lib/serialize.js";
import { parse } from "../lib/validate.js";

export const router = Router();
const body = z.object({ body: z.string().trim().min(1, "Required").max(5000) });

router.get("/cards/:cardId/comments", async (req, res) => {
  await cardAccess(req.params.cardId, req.userId);
  res.json(
    await prisma.comment.findMany({
      where: { cardId: req.params.cardId },
      orderBy: { createdAt: "asc" },
      include: { author: { select: publicUser } },
    }),
  );
});

router.post("/cards/:cardId/comments", async (req, res) => {
  const card = await cardAccess(req.params.cardId, req.userId);
  const data = parse(body, req.body);
  const comment = await prisma.comment.create({
    data: { body: data.body, cardId: card.id, authorId: req.userId },
    include: { author: { select: publicUser } },
  });
  await logActivity({ type: "comment.added", message: `commented on "${card.title}"`, boardId: card.boardId, cardId: card.id, userId: req.userId });
  res.status(201).json(comment);
});

// Only the author can edit or delete their own comment.
async function ownComment(commentId: string, userId: string) {
  const comment = await prisma.comment.findUnique({ where: { id: commentId } });
  if (!comment) throw notFound("Comment");
  await cardAccess(comment.cardId, userId);
  if (comment.authorId !== userId) throw forbidden("You can only change your own comments");
  return comment;
}

router.patch("/comments/:commentId", async (req, res) => {
  const comment = await ownComment(req.params.commentId, req.userId);
  const data = parse(body, req.body);
  res.json(
    await prisma.comment.update({ where: { id: comment.id }, data: { body: data.body }, include: { author: { select: publicUser } } }),
  );
});

router.delete("/comments/:commentId", async (req, res) => {
  const comment = await ownComment(req.params.commentId, req.userId);
  await prisma.comment.delete({ where: { id: comment.id } });
  res.status(204).end();
});
