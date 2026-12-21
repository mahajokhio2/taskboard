import { describe, expect, it } from "vitest";
import type { Card, Filter } from "../types.ts";
import { dueStatus, isFiltering, matchesFilter, emptyFilter } from "./filter.ts";

const now = new Date("2027-01-10T00:00:00Z");
// Test fixtures only fill in the fields the filter reads.
const card = (over: Record<string, unknown> = {}) =>
  ({ title: "Design homepage", description: "", labels: [], assignees: [], dueDate: null, ...over }) as unknown as Card;

describe("matchesFilter", () => {
  it("matches everything with an empty filter", () => {
    expect(isFiltering(emptyFilter)).toBe(false);
    expect(matchesFilter(card(), emptyFilter, now)).toBe(true);
  });
  it("searches title and description, ignoring case", () => {
    expect(matchesFilter(card(), { ...emptyFilter, q: "HOMEPAGE" }, now)).toBe(true);
    expect(matchesFilter(card({ description: "hero banner" }), { ...emptyFilter, q: "banner" }, now)).toBe(true);
    expect(matchesFilter(card(), { ...emptyFilter, q: "invoice" }, now)).toBe(false);
  });
  it("filters by label and assignee", () => {
    const c = card({ labels: [{ id: "l1" }], assignees: [{ id: "u1" }] });
    expect(matchesFilter(c, { ...emptyFilter, labelId: "l1" }, now)).toBe(true);
    expect(matchesFilter(c, { ...emptyFilter, labelId: "l2" }, now)).toBe(false);
    expect(matchesFilter(c, { ...emptyFilter, assigneeId: "u1" }, now)).toBe(true);
    expect(matchesFilter(c, { ...emptyFilter, assigneeId: "u2" }, now)).toBe(false);
  });
  it("filters by due date", () => {
    const overdue = card({ dueDate: "2027-01-05T00:00:00Z" });
    const thisWeek = card({ dueDate: "2027-01-12T00:00:00Z" });
    const later = card({ dueDate: "2027-03-01T00:00:00Z" });
    const f = (due: Filter["due"]) => ({ ...emptyFilter, due });
    expect([overdue, thisWeek, later, card()].map((c) => matchesFilter(c, f("overdue"), now))).toEqual([true, false, false, false]);
    expect([overdue, thisWeek, later, card()].map((c) => matchesFilter(c, f("week"), now))).toEqual([false, true, false, false]);
    expect([overdue, thisWeek, later, card()].map((c) => matchesFilter(c, f("none"), now))).toEqual([false, false, false, true]);
  });
});

describe("dueStatus", () => {
  it("flags overdue and soon", () => {
    expect(dueStatus("2027-01-09T00:00:00Z", now)?.state).toBe("overdue");
    expect(dueStatus("2027-01-11T00:00:00Z", now)?.state).toBe("soon");
    expect(dueStatus("2027-02-11T00:00:00Z", now)?.state).toBe("later");
    expect(dueStatus(null, now)).toBe(null);
  });
});
