import { describe, expect, it } from "vitest";
import { boardWithLists, signUp, type CardJson, type ListJson } from "./helpers.js";

const titles = (list: ListJson) => list.cards.map((c) => c.title);

describe("lists and cards", () => {
  it("reorders lists", async () => {
    const { agent } = await signUp();
    const board = await boardWithLists(agent, "A", "B", "C");
    await agent.patch(`/api/lists/${board.lists[2].id}`).send({ position: 0 }).expect(200);
    const after = (await agent.get(`/api/boards/${board.id}`)).body;
    expect(after.lists.map((l: ListJson) => l.title)).toEqual(["C", "A", "B"]);
  });

  it("renames and deletes a list, closing the gap", async () => {
    const { agent } = await signUp();
    const board = await boardWithLists(agent, "A", "B", "C");
    await agent.patch(`/api/lists/${board.lists[0].id}`).send({ title: "Backlog" }).expect(200);
    await agent.delete(`/api/lists/${board.lists[1].id}`).expect(204);
    const after = (await agent.get(`/api/boards/${board.id}`)).body;
    expect(after.lists.map((l: ListJson) => [l.title, l.position])).toEqual([["Backlog", 0], ["C", 1]]);
  });

  it("creates, edits and deletes a card", async () => {
    const { agent } = await signUp();
    const board = await boardWithLists(agent, "To do");
    const card = (await agent.post(`/api/lists/${board.lists[0].id}/cards`).send({ title: "Write tests" }).expect(201)).body;

    const edited = await agent.patch(`/api/cards/${card.id}`).send({ description: "With supertest", dueDate: "2027-01-15" });
    expect(edited.status).toBe(200);
    expect(edited.body.description).toBe("With supertest");
    expect(edited.body.dueDate).toMatch(/^2027-01-15/);

    await agent.delete(`/api/cards/${card.id}`).expect(204);
    await agent.get(`/api/cards/${card.id}`).expect(404);
  });

  it("moves a card to another list at a given position and logs it", async () => {
    const { agent } = await signUp();
    const board = await boardWithLists(agent, "To do", "Done");
    const [todo, done] = board.lists;
    const add = (listId: string, title: string) => agent.post(`/api/lists/${listId}/cards`).send({ title }).then((r) => r.body);
    const a = await add(todo.id, "a");
    await add(todo.id, "b");
    await add(done.id, "x");
    await add(done.id, "y");

    await agent.post(`/api/cards/${a.id}/move`).send({ listId: done.id, position: 1 }).expect(200);

    const after = (await agent.get(`/api/boards/${board.id}`)).body;
    expect(titles(after.lists[0])).toEqual(["b"]);
    expect(titles(after.lists[1])).toEqual(["x", "a", "y"]);
    expect(after.lists[1].cards.map((c: CardJson) => c.position)).toEqual([0, 1, 2]);

    const detail = (await agent.get(`/api/cards/${a.id}`)).body;
    expect(detail.activity[0].message).toBe('moved "a" from To do to Done');
  });

  it("reorders a card within its list", async () => {
    const { agent } = await signUp();
    const board = await boardWithLists(agent, "To do");
    const list = board.lists[0];
    const ids = [];
    for (const t of ["a", "b", "c"]) ids.push((await agent.post(`/api/lists/${list.id}/cards`).send({ title: t })).body.id);
    await agent.post(`/api/cards/${ids[0]}/move`).send({ listId: list.id, position: 2 }).expect(200);
    const after = (await agent.get(`/api/boards/${board.id}`)).body;
    expect(titles(after.lists[0])).toEqual(["b", "c", "a"]);
  });

  it("refuses to move a card to another user's board", async () => {
    const me = await signUp();
    const other = await signUp();
    const mine = await boardWithLists(me.agent, "Mine");
    const theirs = await boardWithLists(other.agent, "Theirs");
    const card = (await me.agent.post(`/api/lists/${mine.lists[0].id}/cards`).send({ title: "c" })).body;
    await me.agent.post(`/api/cards/${card.id}/move`).send({ listId: theirs.lists[0].id, position: 0 }).expect(403);
  });
});
