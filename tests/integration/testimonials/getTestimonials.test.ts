import { afterAll, afterEach, describe, expect, it, vi } from "vitest";

import request from "supertest";

import app from "../../../src/app.ts";
import prisma from "../../../prisma/client.ts";

describe("GET /testimonials", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("should return all testimonials without authentication", async () => {
    const expectedTestimonials = await prisma.testimonial.findMany({
      select: {
        id: true,
        testimonial: true,
        owner: { select: { id: true, name: true, avatar: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    const response = await request(app).get("/testimonials");

    expect(response.status).toBe(200);
    expect(Array.isArray(response.body)).toBe(true);
    expect(expectedTestimonials.length).toBeGreaterThan(0);
    expect(response.body).toHaveLength(expectedTestimonials.length);
    expect(response.body).toEqual(expectedTestimonials);
  });

  it("should return 500 when the database query fails", async () => {
    vi.spyOn(prisma.testimonial, "findMany").mockRejectedValueOnce(
      new Error("Database error"),
    );

    const response = await request(app).get("/testimonials");

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: "Internal server error",
    });
  });
});
