import type { Prisma } from "@prisma/client";

// Shapes database rows into the JSON the front end uses (flattens join tables, hides password hashes).

export const publicUser = { id: true, name: true, email: true } satisfies Prisma.UserSelect;

export const cardInclude = {
  labels: { include: { label: true } },
  assignees: { include: { user: { select: publicUser } } },
  checklists: { include: { items: { select: { done: true } } } },
  _count: { select: { comments: true } },
} satisfies Prisma.CardInclude;

/** A card row loaded with `cardInclude` (Prisma works out this type from the include above). */
type CardWithSummary = Prisma.CardGetPayload<{ include: typeof cardInclude }>;

export function serializeCard(card: CardWithSummary) {
  const items = card.checklists.flatMap((c) => c.items);
  return {
    id: card.id,
    title: card.title,
    description: card.description,
    dueDate: card.dueDate,
    position: card.position,
    listId: card.listId,
    labels: card.labels.map((l) => l.label),
    assignees: card.assignees.map((a) => a.user),
    commentCount: card._count.comments,
    checklistTotal: items.length,
    checklistDone: items.filter((i) => i.done).length,
  };
}
