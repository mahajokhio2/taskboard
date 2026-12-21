// Tests run against a real PostgreSQL database (TEST_DATABASE_URL), wiped before each test.
// Use a separate database from development: everything in it is deleted.
import { beforeEach, afterAll } from "vitest";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
process.env.AUTH_RATE_LIMIT = "1000";
const { prisma } = await import("../src/db.js");

beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "User", "Board", "BoardMember", "List", "Card", "Label", "CardLabel", "CardAssignee", "Comment", "Checklist", "ChecklistItem", "Activity" CASCADE',
  );
});

afterAll(async () => {
  await prisma.$disconnect();
});
