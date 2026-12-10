import { afterAll, afterEach, describe, expect, it, vi } from "vitest";

import request from "supertest";

import app from "../../../src/app.ts";
import prisma from "../../../prisma/client.ts";

describe("GET /areas", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("should return all areas without authentication", async () => {
    const expectedAreas = await prisma.area.findMany({
      select: {
        id: true,
        name: true,
      },
    });

    const response = await request(app).get("/areas");

    expect(response.status).toBe(200);
    expect(Array.isArray(response.body)).toBe(true);
    expect(expectedAreas.length).toBeGreaterThan(0);
    expect(response.body).toHaveLength(expectedAreas.length);
    expect(response.body).toEqual(expect.arrayContaining(expectedAreas));
  });

  it("should return 500 when the database query fails", async () => {
    vi.spyOn(prisma.area, "findMany").mockRejectedValueOnce(
      new Error("Database error"),
    );

    const response = await request(app).get("/areas");

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: "Internal server error",
    });
  });
});
