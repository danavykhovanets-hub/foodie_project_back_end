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

const CURRENT_USER_EMAIL = "users-followers.current@example.com";
const OLDER_FOLLOWER_EMAIL = "users-followers.older@example.com";
const NEWER_FOLLOWER_EMAIL = "users-followers.newer@example.com";
const FOLLOWED_USER_EMAIL = "users-followers.followed@example.com";
const LONELY_USER_EMAIL = "users-followers.lonely@example.com";
const TEST_EMAILS = [
  CURRENT_USER_EMAIL,
  OLDER_FOLLOWER_EMAIL,
  NEWER_FOLLOWER_EMAIL,
  FOLLOWED_USER_EMAIL,
  LONELY_USER_EMAIL,
];

const NEWER_FOLLOWER_AVATAR = "https://example.com/newer-follower.jpg";
const OLDER_FOLLOW_DATE = new Date("2026-01-01T10:00:00.000Z");
const NEWER_FOLLOW_DATE = new Date("2026-01-02T10:00:00.000Z");

const createUser = (name: string, email: string, avatar?: string) =>
  prisma.user.create({
    data: { name, email, password: "hashed-password", avatar },
  });

const removeTestData = async () => {
  await prisma.user.deleteMany({ where: { email: { in: TEST_EMAILS } } });
};

describe("GET /users/me/followers", () => {
  let currentUserId: string;
  let olderFollowerId: string;
  let newerFollowerId: string;
  let lonelyUserId: string;

  beforeAll(async () => {
    await removeTestData();

    const [
      currentUser,
      olderFollower,
      newerFollower,
      followedUser,
      lonelyUser,
    ] = await Promise.all([
      createUser("Current User", CURRENT_USER_EMAIL),
      createUser("Older Follower", OLDER_FOLLOWER_EMAIL),
      createUser("Newer Follower", NEWER_FOLLOWER_EMAIL, NEWER_FOLLOWER_AVATAR),
      createUser("Followed User", FOLLOWED_USER_EMAIL),
      createUser("Lonely User", LONELY_USER_EMAIL),
    ]);
    currentUserId = currentUser.id;
    olderFollowerId = olderFollower.id;
    newerFollowerId = newerFollower.id;
    lonelyUserId = lonelyUser.id;

    await prisma.follow.createMany({
      data: [
        {
          followerId: olderFollower.id,
          followingId: currentUser.id,
          createdAt: OLDER_FOLLOW_DATE,
        },
        {
          followerId: newerFollower.id,
          followingId: currentUser.id,
          createdAt: NEWER_FOLLOW_DATE,
        },
        // The current user follows someone: that user is not a follower.
        { followerId: currentUser.id, followingId: followedUser.id },
        // A follow between other users must not show up either.
        { followerId: olderFollower.id, followingId: followedUser.id },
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

  it("returns the public profiles of the followers, newest first", async () => {
    authenticatedUser.id = currentUserId;

    const response = await request(app).get("/users/me/followers");

    expect(response.status).toBe(200);
    expect(response.body).toEqual([
      {
        id: newerFollowerId,
        name: "Newer Follower",
        avatar: NEWER_FOLLOWER_AVATAR,
        recipesCount: 0,
      },
      {
        id: olderFollowerId,
        name: "Older Follower",
        avatar: null,
        recipesCount: 0,
      },
    ]);
  });

  it("returns an empty list when nobody follows the user", async () => {
    authenticatedUser.id = lonelyUserId;

    const response = await request(app).get("/users/me/followers");

    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
  });

  it("responds 401 when the request is not authenticated", async () => {
    const response = await request(app).get("/users/me/followers");

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: UNAUTHORIZED_MESSAGE });
  });

  it("responds 500 when the database fails", async () => {
    authenticatedUser.id = currentUserId;
    const findManySpy = vi
      .spyOn(prisma.follow, "findMany")
      .mockRejectedValueOnce(new Error("db down"));

    const response = await request(app).get("/users/me/followers");

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: "Internal server error" });

    findManySpy.mockRestore();
  });
});
