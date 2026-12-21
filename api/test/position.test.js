import { describe, expect, it } from "vitest";
import { reorder } from "../src/lib/position.js";

describe("reorder", () => {
  it("moves an item down", () => expect(reorder(["a", "b", "c"], "a", 2)).toEqual(["b", "c", "a"]));
  it("moves an item up", () => expect(reorder(["a", "b", "c"], "c", 0)).toEqual(["c", "a", "b"]));
  it("inserts a new item from another list", () => expect(reorder(["a", "b"], "x", 1)).toEqual(["a", "x", "b"]));
  it("clamps out-of-range positions", () => expect(reorder(["a", "b"], "x", 99)).toEqual(["a", "b", "x"]));
});
