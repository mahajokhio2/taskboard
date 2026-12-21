// Shapes database rows into the JSON the front end uses (flattens join tables, hides password hashes).

export const publicUser = { id: true, name: true, email: true };

export const cardInclude = {
  labels: { include: { label: true } },
  assignees: { include: { user: { select: publicUser } } },
  checklists: { include: { items: { select: { done: true } } } },
  _count: { select: { comments: true } },
};

export function serializeCard(card) {
  const items = card.checklists?.flatMap((c) => c.items) ?? [];
  return {
    id: card.id,
    title: card.title,
    description: card.description,
    dueDate: card.dueDate,
    position: card.position,
    listId: card.listId,
    labels: card.labels?.map((l) => l.label) ?? [],
    assignees: card.assignees?.map((a) => a.user) ?? [],
    commentCount: card._count?.comments ?? 0,
    checklistTotal: items.length,
    checklistDone: items.filter((i) => i.done).length,
  };
}
