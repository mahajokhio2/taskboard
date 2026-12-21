import { Router } from "express";
import bcrypt from "bcryptjs";
import { rateLimit } from "express-rate-limit";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { config } from "../config.js";
import { prisma } from "../db.js";
import { HttpError } from "../lib/errors.js";
import { parse } from "../lib/validate.js";
import { publicUser } from "../lib/serialize.js";
import { clearAuthCookie, requireAuth, setAuthCookie, signToken } from "../middleware/auth.js";

const BCRYPT_COST = 12;
export const router = Router();

// Slows down password guessing: limited attempts per IP address per 15 minutes.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.authRateLimit,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many attempts, please try again later" },
});

const email = z.email().trim().toLowerCase().max(254);
const password = z.string().min(8, "Must be at least 8 characters").max(200);
const name = z.string().trim().min(1, "Required").max(100);

router.post("/register", authLimiter, async (req, res) => {
  if (!config.allowRegistration) throw new HttpError(403, "Sign-up is disabled");
  const body = parse(z.object({ email, password, name }), req.body);
  if (await prisma.user.findUnique({ where: { email: body.email } })) {
    throw new HttpError(409, "An account with this email already exists");
  }
  const user = await prisma.user.create({
    data: { email: body.email, name: body.name, passwordHash: await bcrypt.hash(body.password, BCRYPT_COST) },
    select: publicUser,
  });
  setAuthCookie(res, signToken(user.id));
  res.status(201).json(user);
});

router.post("/login", authLimiter, async (req, res) => {
  const body = parse(z.object({ email, password: z.string().min(1) }), req.body);
  const user = await prisma.user.findUnique({ where: { email: body.email } });
  // Same message whether the email or the password is wrong, so attackers can't discover accounts.
  if (!user || !(await bcrypt.compare(body.password, user.passwordHash))) {
    throw new HttpError(401, "Incorrect email or password");
  }
  setAuthCookie(res, signToken(user.id));
  res.json({ id: user.id, name: user.name, email: user.email });
});

router.post("/logout", (_req, res) => {
  clearAuthCookie(res);
  res.status(204).end();
});

router.get("/me", requireAuth, async (req, res) => {
  res.json(await prisma.user.findUniqueOrThrow({ where: { id: req.userId }, select: publicUser }));
});

// Account management: change name, email or password.
router.patch("/me", requireAuth, async (req, res) => {
  const body = parse(
    z.object({ name: name.optional(), email: email.optional(), currentPassword: z.string().optional(), newPassword: password.optional() }),
    req.body,
  );
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.userId } });
  const data: Prisma.UserUpdateInput = {};
  if (body.name) data.name = body.name;
  if (body.email && body.email !== user.email) {
    if (await prisma.user.findUnique({ where: { email: body.email } })) throw new HttpError(409, "Email already in use");
    data.email = body.email;
  }
  if (body.newPassword) {
    if (!body.currentPassword || !(await bcrypt.compare(body.currentPassword, user.passwordHash))) {
      throw new HttpError(400, "Current password is incorrect");
    }
    data.passwordHash = await bcrypt.hash(body.newPassword, BCRYPT_COST);
  }
  res.json(await prisma.user.update({ where: { id: user.id }, data, select: publicUser }));
});

// Deleting an account also deletes the boards it owns (database cascade).
router.delete("/me", requireAuth, async (req, res) => {
  const body = parse(z.object({ password: z.string().min(1) }), req.body);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.userId } });
  if (!(await bcrypt.compare(body.password, user.passwordHash))) throw new HttpError(400, "Password is incorrect");
  await prisma.user.delete({ where: { id: user.id } });
  clearAuthCookie(res);
  res.status(204).end();
});
