import request from "supertest";
import type TestAgent from "supertest/lib/agent.js";
import { createApp } from "../src/app.js";

export const app = createApp();

let counter = 0;

/** Signs up a fresh user and returns a supertest agent that keeps their login cookie. */
export async function signUp(name = "Test User") {
  const agent = request.agent(app);
  const email = `user${++counter}-${Date.now()}@example.com`;
  const res = await agent.post("/api/auth/register").send({ email, password: "password123", name });
  if (res.status !== 201) throw new Error(`sign up failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { agent, user: res.body, email };
}

/** Creates a board with the given lists and returns the full board. */
export async function boardWithLists(agent: TestAgent, ...titles: string[]) {
  const board = (await agent.post("/api/boards").send({ title: "Test board" })).body;
  for (const title of titles) await agent.post(`/api/boards/${board.id}/lists`).send({ title });
  return (await agent.get(`/api/boards/${board.id}`)).body;
}

// Minimal shapes of API responses used in assertions.
export interface CardJson { id: string; title: string; position: number; labels: { id: string; name: string }[]; assignees: { id: string }[] }
export interface ListJson { id: string; title: string; position: number; cards: CardJson[] }
export interface LabelJson { id: string; name: string }
