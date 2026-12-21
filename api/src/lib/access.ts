import { prisma } from "../db.js";
import { forbidden, notFound } from "./errors.js";

// Every route that touches board data calls one of these first.
// They load the item, find which board it belongs to, and check the user is on that board.

export async function boardAccess(boardId: string, userId: string) {
  const board = await prisma.board.findUnique({
    where: { id: boardId },
    include: { members: { where: { userId }, select: { userId: true } } },
  });
  if (!board) throw notFound("Board");
  if (board.ownerId !== userId && board.members.length === 0) throw forbidden();
  return board;
}

export async function listAccess(listId: string, userId: string) {
  const list = await prisma.list.findUnique({ where: { id: listId } });
  if (!list) throw notFound("List");
  await boardAccess(list.boardId, userId);
  return list;
}

export async function cardAccess(cardId: string, userId: string) {
  const card = await prisma.card.findUnique({ where: { id: cardId }, include: { list: true } });
  if (!card) throw notFound("Card");
  await boardAccess(card.list.boardId, userId);
  return { ...card, boardId: card.list.boardId };
}

/** The ids of everyone who can use a board: its owner plus its members. */
export async function boardUserIds(boardId: string): Promise<Set<string>> {
  const board = await prisma.board.findUniqueOrThrow({
    where: { id: boardId },
    select: { ownerId: true, members: { select: { userId: true } } },
  });
  return new Set([board.ownerId, ...board.members.map((m) => m.userId)]);
}
