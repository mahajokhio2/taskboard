import { describe, expect, it } from "vitest";
import type { List } from "../types.ts";
import { moveCard, moveList } from "./board.ts";

const lists = [
  { id: "todo", cards: [{ id: "a" }, { id: "b" }] },
  { id: "done", cards: [{ id: "x" }] },
] as unknown as List[]; // test fixtures only need ids
const ids = (ls: List[]) => ls.map((l) => [l.id, l.cards.map((c) => c.id)]);

describe("moveCard", () => {
  it("moves a card to another list", () => {
    expect(ids(moveCard(lists, "a", "done", 1))).toEqual([["todo", ["b"]], ["done", ["x", "a"]]]);
  });
  it("reorders within a list", () => {
    expect(ids(moveCard(lists, "a", "todo", 1))).toEqual([["todo", ["b", "a"]], ["done", ["x"]]]);
  });
  it("does not change the original", () => {
    moveCard(lists, "a", "done", 0);
    expect(ids(lists)).toEqual([["todo", ["a", "b"]], ["done", ["x"]]]);
  });
  it("updates the card's listId", () => {
    expect(moveCard(lists, "a", "done", 0)[1].cards[0].listId).toBe("done");
  });
});

describe("moveList", () => {
  it("moves a list", () => expect(moveList(lists, "done", 0).map((l) => l.id)).toEqual(["done", "todo"]));
});
