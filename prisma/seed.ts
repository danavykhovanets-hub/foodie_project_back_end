// Fills the database with the starter data from prisma/seed-data/*.csv.
// Run with: npx prisma db seed   (or npm run prisma:seed)
// Safe to run again: it clears the tables first, then loads everything from scratch.

import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcrypt";
import { parse } from "csv-parse/sync";
import prisma from "./client.ts";

const DATA_DIR = path.resolve("prisma/seed-data");
const CATEGORIES_LOCAL_FILE = "2_categories.local.csv";

// All seeded users get the same password so the team can log in as them.
const SEED_USER_PASSWORD = process.env.SEED_USER_PASSWORD || "Foodies123!";

type Row = Record<string, string>;

const readCsv = (file: string): Row[] =>
    parse(fs.readFileSync(path.join(DATA_DIR, file), "utf-8"), {
        columns: true,
        skip_empty_lines: true,
    });

// Empty CSV cells become null instead of "".
const orNull = (value: string | undefined) =>
    value && value.trim() !== "" ? value : null;

async function main() {
    const areas = readCsv("1_areas.csv");
    // 2_categories.local.csv (git-ignored) is written by
    // npm run seed:category-images and points to your own Cloudinary.
    const categories = readCsv(
        fs.existsSync(path.join(DATA_DIR, CATEGORIES_LOCAL_FILE))
            ? CATEGORIES_LOCAL_FILE
            : "2_categories.csv",
    );
    const ingredients = readCsv("3_ingredients.csv");
    const users = readCsv("4_users.csv");
    const testimonials = readCsv("5_testimonials.csv");
    const recipes = readCsv("6_recipes.csv");
    const recipeIngredients = readCsv("7_recipe_ingredients.csv");

    // In the CSV a recipe stores category and area as names; the schema links them by id.
    const categoryIdByName = new Map(categories.map((c) => [c.name, c.id]));
    const areaIdByName = new Map(areas.map((a) => [a.name, a.id]));

    const passwordHash = await bcrypt.hash(SEED_USER_PASSWORD, 10);

    await prisma.$transaction(
        async (tx) => {
            // Clear in reverse dependency order.
            await tx.favorite.deleteMany();
            await tx.follow.deleteMany();
            await tx.refreshToken.deleteMany();
            await tx.recipeIngredient.deleteMany();
            await tx.recipe.deleteMany();
            await tx.testimonial.deleteMany();
            await tx.ingredient.deleteMany();
            await tx.category.deleteMany();
            await tx.area.deleteMany();
            await tx.user.deleteMany();

            await tx.area.createMany({
                data: areas.map((a) => ({ id: a.id, name: a.name })),
            });

            await tx.category.createMany({
                data: categories.map((c) => ({
                    id: c.id,
                    name: c.name,
                    description: c.description,
                    image: orNull(c.image),
                    imagePublicId: orNull(c.imagePublicId),
                })),
            });

            await tx.ingredient.createMany({
                data: ingredients.map((i) => ({
                    id: i.id,
                    name: i.name,
                    description: orNull(i.description),
                    img: orNull(i.img),
                })),
            });

            await tx.user.createMany({
                data: users.map((u) => ({
                    id: u.id,
                    name: u.name,
                    email: u.email,
                    password: passwordHash,
                    avatar: orNull(u.avatar),
                })),
            });

            await tx.testimonial.createMany({
                data: testimonials.map((t) => ({
                    id: t.id,
                    ownerId: t.owner_id,
                    testimonial: t.testimonial,
                })),
            });

            await tx.recipe.createMany({
                data: recipes.map((r) => {
                    const categoryId = categoryIdByName.get(r.category);
                    if (!categoryId) {
                        throw new Error(
                            `Recipe ${r.id}: unknown category "${r.category}"`,
                        );
                    }
                    const time = Number.parseInt(r.time, 10);

                    return {
                        id: r.id,
                        title: r.title,
                        description: orNull(r.description),
                        instructions: r.instructions,
                        thumb: orNull(r.thumb),
                        preview: orNull(r.preview),
                        time: Number.isNaN(time) ? null : time,
                        categoryId,
                        areaId: areaIdByName.get(r.area) ?? null,
                        ownerId: r.owner_id,
                    };
                }),
            });

            await tx.recipeIngredient.createMany({
                data: recipeIngredients.map((ri) => ({
                    recipeId: ri.recipe_id,
                    ingredientId: ri.ingredient_id,
                    measure: orNull(ri.measure),
                })),
            });
        },
        { timeout: 60_000 },
    );

    console.log(
        `Seeded: ${areas.length} areas, ${categories.length} categories, ` +
            `${ingredients.length} ingredients, ${users.length} users, ` +
            `${testimonials.length} testimonials, ${recipes.length} recipes, ` +
            `${recipeIngredients.length} recipe ingredients.`,
    );
    console.log(
        `Seeded users can log in with the password: ${SEED_USER_PASSWORD}`,
    );
}

main()
    .catch((error) => {
        console.error(error);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
