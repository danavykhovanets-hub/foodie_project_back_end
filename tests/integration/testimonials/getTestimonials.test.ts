import request from "supertest";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import app from "../../../src/app.ts";
import prisma from "../../../prisma/client.ts";

const TEST_EMAIL = "testimonials.owner@example.com";

const removeTestData = async () => {
  await prisma.testimonial.deleteMany({
    where: { owner: { email: TEST_EMAIL } },
  });
  await prisma.user.deleteMany({ where: { email: TEST_EMAIL } });
};

describe("GET /testimonials", () => {
  let ownerId: string;
  let testimonialId: string;

  beforeAll(async () => {
    await removeTestData();

    const owner = await prisma.user.create({
      data: {
        name: "Testimonials Owner",
        email: TEST_EMAIL,
        password: "hashed-password",
        avatar: "https://example.com/avatar.jpg",
      },
    });
    ownerId = owner.id;

    const testimonial = await prisma.testimonial.create({
      data: {
        testimonial: "Integration test testimonial",
        ownerId: owner.id,
      },
    });
    testimonialId = testimonial.id;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await removeTestData();
    await prisma.$disconnect();
  });

  it("responds 200 with the fields needed to display a testimonial", async () => {
    const response = await request(app).get("/testimonials");

    expect(response.status).toBe(200);
    expect(response.body).toEqual(
      expect.arrayContaining([
        {
          id: testimonialId,
          testimonial: "Integration test testimonial",
          owner: {
            id: ownerId,
            name: "Testimonials Owner",
            avatar: "https://example.com/avatar.jpg",
          },
        },
      ]),
    );
  });

  it("does not require authentication", async () => {
    const response = await request(app).get("/testimonials");

    expect(response.status).not.toBe(401);
  });

  it("responds 500 when the database fails", async () => {
    vi.spyOn(prisma.testimonial, "findMany").mockRejectedValueOnce(
      new Error("db down"),
    );

    const response = await request(app).get("/testimonials");

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: "Internal server error" });
  });
});
