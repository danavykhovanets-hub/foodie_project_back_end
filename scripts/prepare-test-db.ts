// Prepares the test database: applies all migrations and loads the seed data.
// Run once after cloning, and again after anyone adds a new migration:
//   npm run test:db
import "dotenv/config";
import { spawnSync } from "node:child_process";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

if (!testDatabaseUrl) {
  console.error("TEST_DATABASE_URL is not set in .env");
  process.exit(1);
}
if (testDatabaseUrl === process.env.DATABASE_URL) {
  console.error("TEST_DATABASE_URL must be different from DATABASE_URL");
  process.exit(1);
}

const env = { ...process.env, DATABASE_URL: testDatabaseUrl };

const run = (command: string, args: string[]) => {
  console.log(`\n> ${command} ${args.join(" ")}  (on the test database)`);
  const result = spawnSync(command, args, {
    stdio: "inherit",
    env,
    shell: process.platform === "win32",
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
};

run("npx", ["prisma", "migrate", "deploy"]);
run("npx", ["tsx", "prisma/seed.ts"]);

console.log("\nTest database is ready. Run: npm test");
