import "dotenv/config";
import { spawnSync } from "node:child_process";
import { PrismaPg } from "@prisma/adapter-pg";

const originalUploadMigration = "20261208190000_add_image_public_ids";
const sharedImageMigration = "20261208192741_add_cloudinary_public_ids";
const previewImageMigration = "20261209091000_add_preview_public_id";

function runPrisma(...args: string[]) {
  const result = spawnSync("npx", ["--no-install", "prisma", "migrate", ...args], {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Prisma migrate ${args[0]} failed.`);
}

async function findOverlappingMigrations(databaseUrl: string) {
  const schema = new URL(databaseUrl).searchParams.get("schema") ?? "public";
  const history = `"${schema.replaceAll('"', '""')}"."_prisma_migrations"`;
  const adapter = await new PrismaPg(databaseUrl).connect();
  const connection = adapter.underlyingDriver();

  try {
    const { rows: historyTables } = await connection.query<{ exists: boolean }>(
      "SELECT to_regclass($1) IS NOT NULL AS exists",
      [history],
    );
    if (!historyTables[0].exists) return [];

    const { rows: migrations } = await connection.query<{ migration_name: string }>(
      `SELECT migration_name FROM ${history}
       WHERE migration_name = ANY($1) AND finished_at IS NOT NULL AND rolled_back_at IS NULL`,
      [[originalUploadMigration, sharedImageMigration, previewImageMigration]],
    );
    const applied = new Set(migrations.map((migration) => migration.migration_name));
    if (!applied.has(originalUploadMigration)) return [];

    const missing = [sharedImageMigration, previewImageMigration].filter(
      (migration) => !applied.has(migration),
    );
    if (missing.length === 0) return [];

    // The feature migration did all the work of both replacement migrations.
    // Verify their schema effects before marking either one as applied.
    const { rowCount } = await connection.query(
      `SELECT 1 FROM information_schema.columns
       WHERE table_schema = $1 AND data_type = 'text'
         AND is_nullable = 'YES' AND column_default IS NULL
         AND (table_name, column_name) IN (
           ('User', 'avatarPublicId'),
           ('Recipe', 'thumbPublicId'),
           ('Recipe', 'previewPublicId')
         )`,
      [schema],
    );
    if (rowCount !== 3) {
      throw new Error("Cannot reconcile the original upload migration because the three expected nullable text columns are missing or differ.");
    }
    return missing;
  } finally {
    await adapter.dispose();
  }
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is not set.");

  for (const migration of await findOverlappingMigrations(databaseUrl)) {
    runPrisma("resolve", "--applied", migration);
  }
  runPrisma("deploy");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Migration deployment failed.");
  process.exitCode = 1;
});
