import { config } from "./config.js";
import { prisma } from "./db.js";
import { createApp } from "./app.js";

const server = createApp().listen(config.port, () => {
  console.log(`API listening on port ${config.port} (${config.nodeEnv})`);
});

// Close connections cleanly when Docker stops the container.
for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  });
}
