import type { NextFunction, Request, Response } from "express";
import request from "supertest";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import prisma from "../../../prisma/client.ts";
import app from "../../../src/app.ts";
import { UNAUTHORIZED_MESSAGE } from "../../../src/constants/auth.ts";
import {
  INVALID_USER_ID_MESSAGE,
  USER_NOT_FOUND_MESSAGE,
} from "../../../src/constants/users.ts";

const { authenticatedUser } = vi.hoisted(() => ({
  authenticatedUser: { id: null as string | null },
}));

vi.mock("../../../src/middleware/authenticate.ts", () => ({
  default: (req: Request, _res: Response, next: NextFunction) => {
    if (authenticatedUser.id) {
      req.user = { id: authenticatedUser.id };
    }
    next();
  },
}));

const CURRENT_USER_EMAIL = "users-by-id.current@example.com";
const REQUESTED_USER_EMAIL = "users-by-id.requested@example.com";
const TEST_EMAILS = [CURRENT_USER_EMAIL, REQUESTED_USER_EMAIL];
const REQUESTED_USER_AVATAR = "https://example.com/requested-user.jpg";
const TEST_CATEGORY_NAME = "users-by-id integration test category";
const MISSING_USER_ID = "0".repeat(24);

const createUser = (name: string, email: string, avatar?: string) =>
  prisma.user.create({
    data: { name, email, password: "hashed-password", avatar },
  });

const removeTestData = async () => {
  await prisma.user.deleteMany({ where: { email: { in: TEST_EMAILS } } });
  await prisma.category.deleteMany({ where: { name: TEST_CATEGORY_NAME } });
};

describe("GET /users/:id", () => {
  let currentUserId: string;
  let requestedUserId: string;

  beforeAll(async () => {
    await removeTestData();

    const [currentUser, requestedUser, category] = await Promise.all([
      createUser("Current User", CURRENT_USER_EMAIL),
      createUser("Requested User", REQUESTED_USER_EMAIL, REQUESTED_USER_AVATAR),
      prisma.category.create({
        data: {
          name: TEST_CATEGORY_NAME,
          description: "Test category description",
        },
      }),
    ]);
    currentUserId = currentUser.id;
    requestedUserId = requestedUser.id;

    const [recipe] = await prisma.recipe.createManyAndReturn({
      data: ["First recipe", "Second recipe"].map((title) => ({
        title,
        instructions: "Cook it",
        categoryId: category.id,
        ownerId: requestedUser.id,
      })),
      select: { id: true },
    });
    await prisma.favorite.create({
      data: { userId: requestedUser.id, recipeId: recipe.id },
    });
    await prisma.follow.create({
      data: { followerId: currentUser.id, followingId: requestedUser.id },
    });
  });

  beforeEach(() => {
    authenticatedUser.id = currentUserId;
  });

  afterAll(async () => {
    await removeTestData();
    await prisma.$disconnect();
  });

  it("returns only the profile, recipes count and followers count of the requested user", async () => {
    const response = await request(app).get(`/users/${requestedUserId}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: requestedUserId,
      name: "Requested User",
      email: REQUESTED_USER_EMAIL,
      avatar: REQUESTED_USER_AVATAR,
      recipesCount: 2,
      followersCount: 1,
    });
  });

  it("returns zero counters and a null avatar for a user without any activity", async () => {
    const response = await request(app).get(`/users/${currentUserId}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: currentUserId,
      name: "Current User",
      email: CURRENT_USER_EMAIL,
      avatar: null,
      recipesCount: 0,
      followersCount: 0,
    });
  });

  it("responds 400 when the id is invalid", async () => {
    const response = await request(app).get("/users/not-an-id");

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: "Validation failed",
      details: { id: [INVALID_USER_ID_MESSAGE] },
    });
  });

  it("responds 401 when the request is not authenticated", async () => {
    authenticatedUser.id = null;

    const response = await request(app).get(`/users/${requestedUserId}`);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: UNAUTHORIZED_MESSAGE });
  });

  it("responds 404 when the user does not exist", async () => {
    const response = await request(app).get(`/users/${MISSING_USER_ID}`);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: USER_NOT_FOUND_MESSAGE });
  });

  it("responds 500 when the database fails", async () => {
    const findUniqueSpy = vi
      .spyOn(prisma.user, "findUnique")
      .mockRejectedValueOnce(new Error("db down"));

    const response = await request(app).get(`/users/${requestedUserId}`);

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: "Internal server error" });

    findUniqueSpy.mockRestore();
  });
});
