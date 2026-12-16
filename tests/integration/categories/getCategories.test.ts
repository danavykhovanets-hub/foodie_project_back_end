import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

import app from "../../../src/app.ts";
import prisma from "../../../prisma/client.ts";

describe("GET /categories", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    afterAll(async () => {
        await prisma.$disconnect();
    });

    // Verify public endpoint returns all categories sorted by name with image fields.
    it("returns all categories without authentication", async () => {
        const expectedCategories = await prisma.category.findMany({
            select: {
                id: true,
                name: true,
                description: true,
                image: true,
                imagePublicId: true,
            },
            orderBy: { name: "asc" },
        });

        const response = await request(app).get("/categories");

        expect(response.status).toBe(200);
        expect(Array.isArray(response.body)).toBe(true);
        expect(expectedCategories.length).toBeGreaterThan(0);
        expect(response.body).toHaveLength(expectedCategories.length);
        expect(response.body).toEqual(expectedCategories);
        expect(response.body).toHaveLength(15);
        for (const category of response.body) {
            expect(category.description.trim()).not.toBe("");
            expect(category.image).toMatch(/^https:\/\/res\.cloudinary\.com\//);
        }
    });

    // Verify database failure produces HTTP 500 JSON error response.
    it("returns 500 when the database query fails", async () => {
        vi.spyOn(prisma.category, "findMany").mockRejectedValueOnce(
            new Error("Database error"),
        );

        const response = await request(app).get("/categories");

        expect(response.status).toBe(500);
        expect(response.body).toEqual({
            error: "Internal server error",
        });
    });
});
