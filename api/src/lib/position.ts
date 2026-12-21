/**
 * Move `id` to `index` within an ordered array of ids and return the new order.
 * The index is clamped, so asking for position 99 in a 3-item list puts it last.
 *
 * Positions are stored as plain whole numbers (0, 1, 2...). After a move we rewrite
 * the positions of the affected list, which keeps the order simple and always valid.
 */
export function reorder(ids: string[], id: string, index: number): string[] {
  const rest = ids.filter((x) => x !== id);
  const at = Math.max(0, Math.min(index, rest.length));
  rest.splice(at, 0, id);
  return rest;
}
