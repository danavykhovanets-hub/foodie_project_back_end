// Runs before every test file (see vitest.config.ts).
// Points the app at the TEST database so tests never touch your dev data.
import "dotenv/config";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

if (!testDatabaseUrl) {
  throw new Error(
    "TEST_DATABASE_URL is not set in .env. Tests need their own database (see README → Тести).",
  );
}

if (testDatabaseUrl === process.env.DATABASE_URL) {
  throw new Error(
    "TEST_DATABASE_URL must be different from DATABASE_URL, otherwise tests would change your dev data.",
  );
}

process.env.DATABASE_URL = testDatabaseUrl;
process.env.JWT_SECRET = process.env.TEST_JWT_SECRET || "test-jwt-secret";
process.env.NODE_ENV = "test";
