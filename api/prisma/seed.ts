// Creates a demo account with a sample board, so the app can be tried in seconds.
// Safe to run more than once: it skips seeding if the demo user already exists.
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const DEMO_EMAIL = "demo@taskboard.dev";
const DEMO_PASSWORD = "demo1234";

const days = (n: number) => new Date(Date.now() + n * 24 * 60 * 60 * 1000);

async function main() {
  if (await prisma.user.findUnique({ where: { email: DEMO_EMAIL } })) {
    console.log("Seed: demo user already exists, skipping");
    return;
  }
  const hash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const demo = await prisma.user.create({ data: { email: DEMO_EMAIL, name: "Demo User", passwordHash: hash } });
  const alex = await prisma.user.create({ data: { email: "alex@taskboard.dev", name: "Alex Chen", passwordHash: hash } });

  const board = await prisma.board.create({
    data: {
      title: "Website relaunch",
      ownerId: demo.id,
      members: { create: [{ userId: alex.id }] },
      labels: {
        create: [
          { name: "Urgent", color: "red" },
          { name: "Feature", color: "green" },
          { name: "Bug", color: "orange" },
          { name: "Design", color: "purple" },
        ],
      },
    },
    include: { labels: true },
  });
  const label: Record<string, string> = Object.fromEntries(board.labels.map((l) => [l.name, l.id]));

  interface SeedCard {
    title: string;
    description?: string;
    dueDate?: Date;
    labels: string[];
    assignees: string[];
    checklist?: { title: string; items: [string, boolean][] };
    comment?: string;
  }
  const lists: { title: string; cards: SeedCard[] }[] = [
    {
      title: "To do",
      cards: [
        { title: "Write launch announcement", description: "Blog post and email to existing customers.", dueDate: days(6), labels: ["Feature"], assignees: [alex.id] },
        { title: "Set up analytics", labels: [], assignees: [] },
        { title: "Fix broken footer links", dueDate: days(-1), labels: ["Bug", "Urgent"], assignees: [demo.id] },
      ],
    },
    {
      title: "In progress",
      cards: [
        {
          title: "Design new homepage",
          description: "Hero section, pricing teaser and customer logos.",
          dueDate: days(2),
          labels: ["Design"],
          assignees: [demo.id, alex.id],
          checklist: { title: "Homepage sections", items: [["Hero", true], ["Pricing teaser", true], ["Customer logos", false]] },
          comment: "First draft is in Figma, feedback welcome!",
        },
        { title: "Migrate blog content", labels: ["Feature"], assignees: [alex.id] },
      ],
    },
    { title: "Review", cards: [{ title: "Accessibility audit", labels: ["Urgent"], assignees: [] }] },
    { title: "Done", cards: [{ title: "Choose hosting provider", labels: [], assignees: [demo.id] }] },
  ];

  for (const [listIndex, list] of lists.entries()) {
    const createdList = await prisma.list.create({ data: { title: list.title, position: listIndex, boardId: board.id } });
    for (const [cardIndex, card] of list.cards.entries()) {
      const created = await prisma.card.create({
        data: {
          title: card.title,
          description: card.description ?? "",
          dueDate: card.dueDate ?? null,
          position: cardIndex,
          listId: createdList.id,
          labels: { create: card.labels.map((name) => ({ labelId: label[name] })) },
          assignees: { create: card.assignees.map((userId) => ({ userId })) },
          checklists: card.checklist ? {
            create: [{ title: card.checklist.title, items: { create: card.checklist.items.map(([text, done], position) => ({ text, done, position })) } }],
          } : undefined,
          comments: card.comment ? { create: [{ body: card.comment, authorId: alex.id }] } : undefined,
        },
      });
      await prisma.activity.create({
        data: { type: "card.created", message: `added "${created.title}" to ${createdList.title}`, boardId: board.id, cardId: created.id, userId: demo.id },
      });
    }
  }
  console.log(`Seed: created demo board. Sign in with ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
