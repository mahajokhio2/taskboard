import { describe, expect, it } from "vitest";
import { boardWithLists, signUp } from "./helpers.js";

describe("boards", () => {
  it("creates, renames, archives, restores and deletes a board", async () => {
    const { agent } = await signUp();
    const board = (await agent.post("/api/boards").send({ title: "Roadmap" }).expect(201)).body;

    await agent.patch(`/api/boards/${board.id}`).send({ title: "Roadmap 2027" }).expect(200);
    await agent.patch(`/api/boards/${board.id}`).send({ archived: true }).expect(200);
    expect((await agent.get("/api/boards")).body).toHaveLength(0);
    expect((await agent.get("/api/boards?archived=true")).body[0].title).toBe("Roadmap 2027");

    await agent.patch(`/api/boards/${board.id}`).send({ archived: false }).expect(200);
    await agent.delete(`/api/boards/${board.id}`).expect(204);
    await agent.get(`/api/boards/${board.id}`).expect(404);
  });

  it("lists boards with their list and card counts", async () => {
    const { agent } = await signUp();
    const board = await boardWithLists(agent, "To do", "Done");
    await agent.post(`/api/lists/${board.lists[0].id}/cards`).send({ title: "a" });
    await agent.post(`/api/lists/${board.lists[1].id}/cards`).send({ title: "b" });
    const [tile] = (await agent.get("/api/boards")).body;
    expect([tile.listCount, tile.cardCount]).toEqual([2, 2]);
  });

  it("gives new boards default labels", async () => {
    const { agent } = await signUp();
    const board = await boardWithLists(agent);
    expect(board.labels.length).toBeGreaterThan(0);
  });

  it("validates the title", async () => {
    const { agent } = await signUp();
    const res = await agent.post("/api/boards").send({ title: "   " });
    expect(res.status).toBe(400);
    expect(res.body.details.title).toBeDefined();
  });

  it("hides a board from users who are not members", async () => {
    const owner = await signUp("Owner");
    const stranger = await signUp("Stranger");
    const board = await boardWithLists(owner.agent, "To do");

    await stranger.agent.get(`/api/boards/${board.id}`).expect(403);
    await stranger.agent.post(`/api/boards/${board.id}/lists`).send({ title: "Hacked" }).expect(403);
    await stranger.agent.post(`/api/lists/${board.lists[0].id}/cards`).send({ title: "Hacked" }).expect(403);
    expect((await stranger.agent.get("/api/boards")).body).toHaveLength(0);
  });

  it("lets an invited member use the board but not delete it", async () => {
    const owner = await signUp("Owner");
    const member = await signUp("Member");
    const board = await boardWithLists(owner.agent, "To do");

    await owner.agent.post(`/api/boards/${board.id}/members`).send({ email: member.email }).expect(201);
    await member.agent.get(`/api/boards/${board.id}`).expect(200);
    await member.agent.post(`/api/lists/${board.lists[0].id}/cards`).send({ title: "Mine" }).expect(201);
    await member.agent.delete(`/api/boards/${board.id}`).expect(403);
  });
});
