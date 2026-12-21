import request from "supertest";
import { describe, expect, it } from "vitest";
import { app, signUp } from "./helpers.js";

describe("authentication", () => {
  it("signs up, reads the current user and signs out", async () => {
    const { agent, user } = await signUp("Maha");
    expect(user).toMatchObject({ name: "Maha" });
    expect(user).not.toHaveProperty("passwordHash");

    const me = await agent.get("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.id).toBe(user.id);

    await agent.post("/api/auth/logout").expect(204);
    await agent.get("/api/auth/me").expect(401);
  });

  it("sets the login cookie as httpOnly", async () => {
    const res = await request(app).post("/api/auth/register").send({ email: "c@example.com", password: "password123", name: "C" });
    expect(res.headers["set-cookie"][0]).toMatch(/HttpOnly/);
  });

  it("rejects a wrong password with a generic message", async () => {
    const { email } = await signUp();
    const res = await request(app).post("/api/auth/login").send({ email, password: "wrong-password" });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe("Incorrect email or password");
  });

  it("rejects duplicate emails and short passwords", async () => {
    const { email } = await signUp();
    await request(app).post("/api/auth/register").send({ email, password: "password123", name: "X" }).expect(409);
    const res = await request(app).post("/api/auth/register").send({ email: "new@example.com", password: "short", name: "X" });
    expect(res.status).toBe(400);
    expect(res.body.details.password).toBeDefined();
  });

  it("blocks every board route without a login", async () => {
    await request(app).get("/api/boards").expect(401);
    await request(app).post("/api/boards").send({ title: "x" }).expect(401);
  });

  it("changes the password only with the current password", async () => {
    const { agent, email } = await signUp();
    await agent.patch("/api/auth/me").send({ currentPassword: "nope", newPassword: "newpassword1" }).expect(400);
    await agent.patch("/api/auth/me").send({ currentPassword: "password123", newPassword: "newpassword1" }).expect(200);
    await request(app).post("/api/auth/login").send({ email, password: "newpassword1" }).expect(200);
  });

  it("deletes the account", async () => {
    const { agent, email } = await signUp();
    await agent.delete("/api/auth/me").send({ password: "password123" }).expect(204);
    await request(app).post("/api/auth/login").send({ email, password: "password123" }).expect(401);
  });
});

describe("public config", () => {
  it("tells the sign-in page whether sign-up is open", async () => {
    const res = await request(app).get("/api/config").expect(200);
    expect(res.body).toEqual({ allowRegistration: true, showDemoLogin: true });
  });
});
