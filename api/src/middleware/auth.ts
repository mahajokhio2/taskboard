import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { prisma } from "../db.js";
import { HttpError } from "../lib/errors.js";

export const AUTH_COOKIE = "tb_token";
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// Tell TypeScript that, after requireAuth runs, every request has a userId.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      userId: string;
    }
  }
}

export function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

/** The login token lives in an httpOnly cookie, so JavaScript in the page can never read it. */
export function setAuthCookie(res: Response, token: string) {
  res.cookie(AUTH_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.cookieSecure,
    maxAge: WEEK_MS,
    path: "/",
  });
}

export function clearAuthCookie(res: Response) {
  res.clearCookie(AUTH_COOKIE, { path: "/" });
}

/** Middleware: rejects the request with 401 unless it carries a valid login token. Sets req.userId. */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token: string | undefined = req.cookies?.[AUTH_COOKIE] ?? (header?.startsWith("Bearer ") ? header.slice(7) : undefined);
  if (!token) throw new HttpError(401, "Not signed in");

  let userId: string;
  try {
    userId = (jwt.verify(token, config.jwtSecret) as jwt.JwtPayload).sub as string;
  } catch {
    throw new HttpError(401, "Session expired, please sign in again");
  }
  const exists = await prisma.user.count({ where: { id: userId } });
  if (!exists) throw new HttpError(401, "Account no longer exists");

  req.userId = userId;
  next();
}
