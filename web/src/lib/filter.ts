import type { Card, Filter } from "../types.ts";

// Pure functions for the board's search and filter bar (no React, so they are easy to unit test).

export const emptyFilter: Filter = { q: "", labelId: "", assigneeId: "", due: "" };

export const isFiltering = (f: Filter) => Boolean(f.q.trim() || f.labelId || f.assigneeId || f.due);

const DAY = 24 * 60 * 60 * 1000;

/** Does a card match every active filter? `due` is one of: "", "overdue", "week", "none". */
export function matchesFilter(card: Card, filter: Filter, now = new Date()): boolean {
  const q = filter.q.trim().toLowerCase();
  if (q && !card.title.toLowerCase().includes(q) && !(card.description ?? "").toLowerCase().includes(q)) return false;
  if (filter.labelId && !card.labels.some((l) => l.id === filter.labelId)) return false;
  if (filter.assigneeId && !card.assignees.some((a) => a.id === filter.assigneeId)) return false;

  const due = card.dueDate ? new Date(card.dueDate).getTime() : null;
  if (filter.due === "none" && due !== null) return false;
  if (filter.due === "overdue" && !(due !== null && due < now.getTime())) return false;
  if (filter.due === "week" && !(due !== null && due >= now.getTime() && due <= now.getTime() + 7 * DAY)) return false;
  return true;
}

/** How to show a due date on a card: its text and whether it is overdue or due soon. */
export function dueStatus(dueDate: string | null, now = new Date()) {
  if (!dueDate) return null;
  const due = new Date(dueDate);
  const text = due.toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" });
  const diff = due.getTime() - now.getTime();
  return { text, state: diff < 0 ? "overdue" : diff < 2 * DAY ? "soon" : "later" };
}
