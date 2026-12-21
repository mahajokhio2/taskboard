// Create an account, or change an existing account's password, from the server's command line.
// Needed when public sign-up is switched off (ALLOW_REGISTRATION=false).
//
//   docker compose -f docker-compose.yml -f docker-compose.prod.yml exec api \
//     node dist/src/cli/set-user.js you@example.com "Your Name"
//
// It then asks for the password (typing is hidden), so the password never lands in shell history.
import bcrypt from "bcryptjs";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { prisma } from "../db.js";

function askHidden(question: string): Promise<string> {
  let muted = false;
  const output = new Writable({
    write(chunk, _enc, done) {
      if (!muted) process.stdout.write(chunk);
      done();
    },
  });
  const rl = createInterface({ input: process.stdin, output, terminal: true });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
    muted = true;
  });
}

async function main() {
  const [emailArg, name] = process.argv.slice(2);
  if (!emailArg) {
    console.error('Usage: node dist/src/cli/set-user.js <email> ["Full name" (needed for a new account)]');
    process.exit(1);
  }
  const email = emailArg.trim().toLowerCase();
  const password = process.env.NEW_PASSWORD ?? (await askHidden("New password (8+ characters): "));
  if (password.length < 8) throw new Error("Password must be at least 8 characters");
  const passwordHash = await bcrypt.hash(password, 12);

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    await prisma.user.update({ where: { email }, data: { passwordHash, ...(name ? { name } : {}) } });
    console.log(`Password updated for ${email}`);
  } else {
    if (!name) throw new Error('New account: add the full name, e.g. set-user.js you@example.com "Your Name"');
    await prisma.user.create({ data: { email, name, passwordHash } });
    console.log(`Account created for ${email}`);
  }
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
