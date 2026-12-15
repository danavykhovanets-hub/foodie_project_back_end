import request from "supertest";

import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import prisma from "../../../prisma/client.ts";
import app from "../../../src/app.ts";
import { createTokens } from "../../../src/utils/tokens.ts";

import {
  INVALID_USER_ID_MESSAGE,
  FOLLOW_NOT_FOUND_MESSAGE,
} from "../../../src/constants/users.ts";

const FOLLOWER_EMAIL = "unfollow.current@example.com";
const FOLLOWING_EMAIL = "unfollow.target@example.com";
const TEST_EMAILS = [FOLLOWER_EMAIL, FOLLOWING_EMAIL];
const MISSING_USER_ID = "0".repeat(24);

describe("DELETE /users/:id/follow", () => {
  let followerId: string;
  let followingId: string;
  let accessToken: string;

  beforeAll(async () => {
    await prisma.user.deleteMany({
      where: { email: { in: TEST_EMAILS } },
    });

    const follower = await prisma.user.create({
      data: {
        name: "Current User",
        email: FOLLOWER_EMAIL,
        password: "hashed-password",
      },
    });

    const following = await prisma.user.create({
      data: {
        name: "Target User",
        email: FOLLOWING_EMAIL,
        password: "hashed-password",
      },
    });

    followerId = follower.id;
    followingId = following.id;

    const tokens = await createTokens(followerId);
    accessToken = tokens.accessToken;
  });

  beforeEach(async () => {
    await prisma.follow.deleteMany({
      where: {
        followerId: { in: [followerId, followingId] },
      },
    });

    await prisma.follow.createMany({
      data: [
        { followerId, followingId },
        {
          followerId: followingId,
          followingId: followerId,
        },
      ],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { email: { in: TEST_EMAILS } },
    });

    await prisma.$disconnect();
  });

  const unfollow = (id: string) =>
    request(app)
      .delete(`/users/${id}/follow`)
      .set("Authorization", `Bearer ${accessToken}`);

  it("removes a follow relationship", async () => {
    const response = await unfollow(followingId);

    expect(response.status).toBe(204);
    expect(response.text).toBe("");

    const savedFollow = await prisma.follow.findFirst({
      where: { followerId, followingId },
    });

    expect(savedFollow).toBeNull();

    const reverseFollow = await prisma.follow.findFirst({
      where: {
        followerId: followingId,
        followingId: followerId,
      },
    });

    expect(reverseFollow).not.toBeNull();
  });

  it("responds 400 when the id is invalid", async () => {
    const response = await unfollow("invalid-id");

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: "Validation failed",
      details: { id: [INVALID_USER_ID_MESSAGE] },
    });
  });

  it("responds 401 without authentication", async () => {
    const response = await request(app).delete(`/users/${followingId}/follow`);

    expect(response.status).toBe(401);
  });

  it("responds 404 when the follow does not exist", async () => {
    await prisma.follow.deleteMany({
      where: { followerId, followingId },
    });

    const response = await unfollow(followingId);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: FOLLOW_NOT_FOUND_MESSAGE,
    });
  });

  it("responds 404 when the target user does not exist", async () => {
    const response = await unfollow(MISSING_USER_ID);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: FOLLOW_NOT_FOUND_MESSAGE,
    });
  });

  it("responds 500 when the database fails", async () => {
    vi.spyOn(prisma.follow, "deleteMany").mockRejectedValueOnce(
      new Error("db down"),
    );

    const response = await unfollow(followingId);

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: "Internal server error",
    });
  });
});
