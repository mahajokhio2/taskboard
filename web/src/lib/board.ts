import type { List } from "../types.ts";

// Pure helpers for updating the board on screen before the server confirms (optimistic updates).

/** Find which list a card is in, and where. */
export function findCard(lists: List[], cardId: string) {
  for (const list of lists) {
    const index = list.cards.findIndex((c) => c.id === cardId);
    if (index !== -1) return { list, index, card: list.cards[index] };
  }
  return null;
}

/** Return new lists with the card moved to `toListId` at `toIndex`. The input is not changed. */
export function moveCard(lists: List[], cardId: string, toListId: string, toIndex: number): List[] {
  const found = findCard(lists, cardId);
  if (!found) return lists;
  const card = { ...found.card, listId: toListId };
  const without = lists.map((l) => (l.id === found.list.id ? { ...l, cards: l.cards.filter((c) => c.id !== cardId) } : l));
  return without.map((l) => {
    if (l.id !== toListId) return l;
    const cards = [...l.cards];
    cards.splice(Math.max(0, Math.min(toIndex, cards.length)), 0, card);
    return { ...l, cards };
  });
}

/** Return new lists with one list moved to a new index. */
export function moveList(lists: List[], listId: string, toIndex: number): List[] {
  const from = lists.findIndex((l) => l.id === listId);
  if (from === -1) return lists;
  const next = [...lists];
  const [list] = next.splice(from, 1);
  next.splice(toIndex, 0, list);
  return next;
}
