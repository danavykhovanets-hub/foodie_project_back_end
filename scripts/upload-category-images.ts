// Uploads the category images from prisma/seed-data/categories/ to YOUR Cloudinary
// (CLOUDINARY_* in .env) and writes their URLs to prisma/seed-data/2_categories.local.csv.
// prisma/seed.ts uses that file instead of 2_categories.csv when it exists.
// The local file is git-ignored: without running this script you keep the shared images.
//
//   npm run seed:category-images           write the local CSV, then run npm run prisma:seed
//   npm run seed:category-images -- --db   also update image fields of existing categories in DATABASE_URL
//
// Safe to run again: images are overwritten under the same public id.
// To go back to the shared images, delete 2_categories.local.csv and run the seed.
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";
import { cloudinary } from "../src/services/cloudinary.ts";

const DATA_DIR = path.resolve("prisma/seed-data");
const SOURCE_CSV = path.join(DATA_DIR, "2_categories.csv");
const LOCAL_CSV = path.join(DATA_DIR, "2_categories.local.csv");
const IMAGES_DIR = path.join(DATA_DIR, "categories");
const FOLDER = "foodies/categories";

const updateDb = process.argv.includes("--db");

type Row = Record<string, string>;

const missingEnv = [
    "CLOUDINARY_CLOUD_NAME",
    "CLOUDINARY_API_KEY",
    "CLOUDINARY_API_SECRET",
].filter((key) => !process.env[key]);
if (missingEnv.length > 0) {
    console.error(`Set ${missingEnv.join(", ")} in .env`);
    process.exit(1);
}

const csvText = fs.readFileSync(SOURCE_CSV, "utf-8");
const rows: Row[] = parse(csvText, { columns: true, skip_empty_lines: true });
const header = Object.keys(rows[0]);

// Image file name = last part of the shared public id ("foodies/categories/beef" -> beef.jpg).
const imageName = (row: Row) =>
    (row.imagePublicId?.split("/").pop() || row.name).toLowerCase();

// Check every file first, so we never upload only half of the images.
const missingFiles = rows
    .map((row) => path.join(IMAGES_DIR, `${imageName(row)}.jpg`))
    .filter((file) => !fs.existsSync(file));
if (missingFiles.length > 0) {
    console.error(`Missing images:\n  ${missingFiles.join("\n  ")}`);
    process.exit(1);
}

console.log(
    `Uploading ${rows.length} images to Cloudinary "${process.env.CLOUDINARY_CLOUD_NAME}"...`,
);

const updated: Row[] = [];
for (const row of rows) {
    const name = imageName(row);
    const result = await cloudinary.uploader.upload(
        path.join(IMAGES_DIR, `${name}.jpg`),
        { folder: FOLDER, public_id: name, overwrite: true, invalidate: true },
    );
    console.log(`  ${row.name} -> ${result.public_id}`);
    updated.push({
        ...row,
        image: result.secure_url,
        imagePublicId: result.public_id,
    });
}

const quote = (value: string | undefined) =>
    `"${(value ?? "").replaceAll('"', '""')}"`;
const csvLines = [header, ...updated.map((row) => header.map((h) => row[h]))]
    .map((cells) => cells.map(quote).join(","));
fs.writeFileSync(LOCAL_CSV, `${csvLines.join("\n")}\n`);
console.log(`Saved ${path.relative(process.cwd(), LOCAL_CSV)}`);

if (updateDb) {
    // Imported only here, so the script works without DATABASE_URL when --db is not used.
    const { default: prisma } = await import("../prisma/client.ts");
    try {
        let count = 0;
        for (const row of updated) {
            const { count: changed } = await prisma.category.updateMany({
                where: { id: row.id },
                data: { image: row.image, imagePublicId: row.imagePublicId },
            });
            if (changed === 0) {
                console.warn(`  Category ${row.name} (${row.id}) is not in the database`);
            }
            count += changed;
        }
        console.log(`Updated ${count} categories in the database.`);
    } finally {
        await prisma.$disconnect();
    }
} else {
    console.log("Run npm run prisma:seed to load the new images into the database.");
}
