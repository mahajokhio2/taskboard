import express from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { config } from "./config.js";
import { prisma } from "./db.js";
import { requireAuth } from "./middleware/auth.js";
import { errorHandler, notFoundHandler } from "./middleware/error.js";
import { router as authRouter } from "./routes/auth.js";
import { router as boardsRouter } from "./routes/boards.js";
import { router as listsRouter } from "./routes/lists.js";
import { router as cardsRouter } from "./routes/cards.js";
import { router as labelsRouter } from "./routes/labels.js";
import { router as commentsRouter } from "./routes/comments.js";
import { router as checklistsRouter } from "./routes/checklists.js";
import { router as usersRouter } from "./routes/users.js";

/** Builds the Express app. Kept separate from server.js so tests can use it without opening a port. */
export function createApp() {
  const app = express();
  app.set("trust proxy", config.trustProxyHops); // behind Nginx (and the tunnel): use the real client IP for rate limiting
  app.use(helmet());
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  // Allow the Vite dev server (a different port) to call the API with cookies during development.
  app.use((req, res, next) => {
    if (req.headers.origin === config.corsOrigin) {
      res.setHeader("Access-Control-Allow-Origin", config.corsOrigin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE");
      if (req.method === "OPTIONS") return res.status(204).end();
    }
    next();
  });

  // Health check for Docker and the deploy pipeline: also confirms the database answers.
  app.get("/api/health", async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ok" });
  });

  // Public settings the sign-in page needs (whether sign-up is open, whether to show the demo login).
  app.get("/api/config", (_req, res) => {
    res.json({ allowRegistration: config.allowRegistration, showDemoLogin: config.showDemoLogin });
  });

  app.use("/api/auth", authRouter);

  // Everything below needs a signed-in user.
  const api = express.Router();
  api.use(requireAuth);
  api.use("/boards", boardsRouter);
  api.use(listsRouter);
  api.use(cardsRouter);
  api.use(labelsRouter);
  api.use(commentsRouter);
  api.use(checklistsRouter);
  api.use(usersRouter);
  app.use("/api", api);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
