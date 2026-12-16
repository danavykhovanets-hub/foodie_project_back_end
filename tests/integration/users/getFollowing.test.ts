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

const CURRENT_USER_EMAIL = "users-following.current@example.com";
const OLDER_FOLLOWED_EMAIL = "users-following.older@example.com";
const NEWER_FOLLOWED_EMAIL = "users-following.newer@example.com";
const FOLLOWER_EMAIL = "users-following.follower@example.com";
const LONELY_USER_EMAIL = "users-following.lonely@example.com";
const TEST_EMAILS = [
  CURRENT_USER_EMAIL,
  OLDER_FOLLOWED_EMAIL,
  NEWER_FOLLOWED_EMAIL,
  FOLLOWER_EMAIL,
  LONELY_USER_EMAIL,
];

const NEWER_FOLLOWED_AVATAR = "https://example.com/newer-followed.jpg";
const OLDER_FOLLOW_DATE = new Date("2026-01-01T10:00:00.000Z");
const NEWER_FOLLOW_DATE = new Date("2026-01-02T10:00:00.000Z");

const createUser = (name: string, email: string, avatar?: string) =>
  prisma.user.create({
    data: { name, email, password: "hashed-password", avatar },
  });

const removeTestData = async () => {
  await prisma.user.deleteMany({ where: { email: { in: TEST_EMAILS } } });
};

describe("GET /users/me/following", () => {
  let currentUserId: string;
  let olderFollowedId: string;
  let newerFollowedId: string;
  let lonelyUserId: string;

  beforeAll(async () => {
    await removeTestData();

    const [currentUser, olderFollowed, newerFollowed, follower, lonelyUser] =
      await Promise.all([
        createUser("Current User", CURRENT_USER_EMAIL),
        createUser("Older Followed", OLDER_FOLLOWED_EMAIL),
        createUser(
          "Newer Followed",
          NEWER_FOLLOWED_EMAIL,
          NEWER_FOLLOWED_AVATAR,
        ),
        createUser("Follower", FOLLOWER_EMAIL),
        createUser("Lonely User", LONELY_USER_EMAIL),
      ]);
    currentUserId = currentUser.id;
    olderFollowedId = olderFollowed.id;
    newerFollowedId = newerFollowed.id;
    lonelyUserId = lonelyUser.id;

    await prisma.follow.createMany({
      data: [
        {
          followerId: currentUser.id,
          followingId: olderFollowed.id,
          createdAt: OLDER_FOLLOW_DATE,
        },
        {
          followerId: currentUser.id,
          followingId: newerFollowed.id,
          createdAt: NEWER_FOLLOW_DATE,
        },
        // Someone follows the current user: that user is not in "following".
        { followerId: follower.id, followingId: currentUser.id },
        // A follow between other users must not show up either.
        { followerId: follower.id, followingId: olderFollowed.id },
      ],
    });
  });

  beforeEach(() => {
    authenticatedUser.id = null;
  });

  afterAll(async () => {
    await removeTestData();
    await prisma.$disconnect();
  });

  it("returns the public profiles of the followed users, newest first", async () => {
    authenticatedUser.id = currentUserId;

    const response = await request(app).get("/users/me/following");

    expect(response.status).toBe(200);
    expect(response.body).toEqual([
      {
        id: newerFollowedId,
        name: "Newer Followed",
        avatar: NEWER_FOLLOWED_AVATAR,
        recipesCount: 0,
      },
      {
        id: olderFollowedId,
        name: "Older Followed",
        avatar: null,
        recipesCount: 0,
      },
    ]);
  });

  it("returns an empty list when the user follows nobody", async () => {
    authenticatedUser.id = lonelyUserId;

    const response = await request(app).get("/users/me/following");

    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
  });

  it("responds 401 when the request is not authenticated", async () => {
    const response = await request(app).get("/users/me/following");

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: UNAUTHORIZED_MESSAGE });
  });

  it("responds 500 when the database fails", async () => {
    authenticatedUser.id = currentUserId;
    const findManySpy = vi
      .spyOn(prisma.follow, "findMany")
      .mockRejectedValueOnce(new Error("db down"));

    const response = await request(app).get("/users/me/following");

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: "Internal server error" });

    findManySpy.mockRestore();
  });
});
