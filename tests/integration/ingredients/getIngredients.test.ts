import { afterAll, afterEach, describe, expect, it, vi } from "vitest";

import request from "supertest";

import app from "../../../src/app.ts";
import prisma from "../../../prisma/client.ts";
import * as loggers from "../../../src/utils/loggers.ts";

describe("GET /ingredients", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("should return all ingredients without authentication", async () => {
    const expectedIngredients = await prisma.ingredient.findMany({
      select: {
        id: true,
        name: true,
        description: true,
        img: true,
      },
      orderBy: {
        name: "asc",
      },
    });

    const response = await request(app).get("/ingredients");

    expect(response.status).toBe(200);
    expect(Array.isArray(response.body)).toBe(true);
    expect(expectedIngredients.length).toBeGreaterThan(0);
    expect(response.body).toHaveLength(expectedIngredients.length);
    expect(response.body).toEqual(expectedIngredients);
  });

  it("should return 500 when the database query fails", async () => {
    const error = new Error("Database error");

    vi.spyOn(prisma.ingredient, "findMany").mockRejectedValueOnce(error);

    const errorLogSpy = vi.spyOn(loggers, "showRequestErrorLog");

    const response = await request(app).get("/ingredients");

    expect(response.status).toBe(500);

    expect(response.body).toEqual({
      error: "Internal server error",
    });

    expect(errorLogSpy).toHaveBeenCalledWith(
      "Unhandled error",
      expect.objectContaining({
        method: "GET",
        originalUrl: "/ingredients",
      }),
      expect.objectContaining({
        status: 500,
        message: "Failed to retrieve ingredients",
        cause: error,
      })
    );
  });
});
