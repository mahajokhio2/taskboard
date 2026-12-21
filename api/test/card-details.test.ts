import { describe, expect, it } from "vitest";
import { boardWithLists, signUp, type CardJson, type LabelJson } from "./helpers.js";

async function setup() {
  const owner = await signUp("Owner");
  const board = await boardWithLists(owner.agent, "To do");
  const card = (await owner.agent.post(`/api/lists/${board.lists[0].id}/cards`).send({ title: "Card" })).body;
  return { ...owner, board, card };
}

describe("card details", () => {
  it("adds, edits and deletes comments, author only", async () => {
    const { agent, board, card } = await setup();
    const other = await signUp("Other");
    const { email } = other;
    await agent.post(`/api/boards/${board.id}/members`).send({ email }).expect(201);

    const comment = (await agent.post(`/api/cards/${card.id}/comments`).send({ body: "Looks good" }).expect(201)).body;
    expect(comment.author.name).toBe("Owner");

    await other.agent.patch(`/api/comments/${comment.id}`).send({ body: "edited" }).expect(403);
    await agent.patch(`/api/comments/${comment.id}`).send({ body: "Looks great" }).expect(200);
    await agent.post(`/api/cards/${card.id}/comments`).send({ body: "" }).expect(400);

    const detail = (await agent.get(`/api/cards/${card.id}`)).body;
    expect(detail.comments.map((c: { body: string }) => c.body)).toEqual(["Looks great"]);
    await agent.delete(`/api/comments/${comment.id}`).expect(204);
  });

  it("attaches and removes labels", async () => {
    const { agent, board, card } = await setup();
    const label = (await agent.post(`/api/boards/${board.id}/labels`).send({ name: "Blocked", color: "red" }).expect(201)).body;
    await agent.put(`/api/cards/${card.id}/labels/${label.id}`).expect(204);
    expect((await agent.get(`/api/cards/${card.id}`)).body.labels.map((l: LabelJson) => l.name)).toContain("Blocked");
    await agent.delete(`/api/cards/${card.id}/labels/${label.id}`).expect(204);
    expect((await agent.get(`/api/cards/${card.id}`)).body.labels).toHaveLength(0);
    await agent.post(`/api/boards/${board.id}/labels`).send({ name: "Bad", color: "not-a-colour" }).expect(400);
  });

  it("builds a checklist and tracks progress", async () => {
    const { agent, board, card } = await setup();
    const checklist = (await agent.post(`/api/cards/${card.id}/checklists`).send({ title: "Steps" }).expect(201)).body;
    const one = (await agent.post(`/api/checklists/${checklist.id}/items`).send({ text: "One" }).expect(201)).body;
    await agent.post(`/api/checklists/${checklist.id}/items`).send({ text: "Two" }).expect(201);
    await agent.patch(`/api/checklist-items/${one.id}`).send({ done: true }).expect(200);

    const boardCard = (await agent.get(`/api/boards/${board.id}`)).body.lists[0].cards[0];
    expect([boardCard.checklistDone, boardCard.checklistTotal]).toEqual([1, 2]);
  });

  it("assigns only board members", async () => {
    const { agent, user, card } = await setup();
    const stranger = await signUp("Stranger");
    await agent.put(`/api/cards/${card.id}/assignees/${user.id}`).expect(204);
    await agent.put(`/api/cards/${card.id}/assignees/${stranger.user.id}`).expect(400);
    expect((await agent.get(`/api/cards/${card.id}`)).body.assignees.map((a: { id: string }) => a.id)).toEqual([user.id]);
  });

  it("searches and filters cards", async () => {
    const { agent, board } = await setup();
    const listId = board.lists[0].id;
    const urgent = board.labels.find((l: LabelJson) => l.name === "Urgent");
    const late = (await agent.post(`/api/lists/${listId}/cards`).send({ title: "Pay invoice", dueDate: "2020-01-01" })).body;
    await agent.put(`/api/cards/${late.id}/labels/${urgent.id}`);

    const search = (q: Record<string, string>) => agent.get(`/api/boards/${board.id}/cards`).query(q).then((r) => r.body.map((c: CardJson) => c.title));
    expect(await search({ q: "invoice" })).toEqual(["Pay invoice"]);
    expect(await search({ labelId: urgent.id })).toEqual(["Pay invoice"]);
    expect(await search({ due: "overdue" })).toEqual(["Pay invoice"]);
    expect(await search({ due: "none" })).toEqual(["Card"]);
  });
});
